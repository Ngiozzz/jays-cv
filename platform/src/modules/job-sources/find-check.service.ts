import "server-only";
import { AiUnavailableError, checkFinds } from "@/modules/ai/claude";
import { decideFind, FIND_CHECK_BATCH, staleFind, type FindCheck } from "@/modules/ai/find-check";
import { aiStopped } from "@/modules/ai/tokens";
import { getTokenBalance } from "@/modules/ai/tokens.service";
import { recordUsage } from "@/modules/ai/tokens.repo";
import { jobDraftSchema } from "@/modules/jobs/jobs.schema";
import { todayInNairobi } from "@/modules/jobs/jobs.rules";
import { tenantDb } from "@/lib/tenant-db";

// "AI check": the AI's second look at jobs the sources found and that are waiting to be checked.
// Only proven jobs stay for a person: the AI must find how to apply, and a deadline or a recent posting
// date, copied word for word from the advert. Everything else is set aside with the reason (kept a
// week, so it can be restored): not a job, closed, staff only, or "couldn't confirm".

export type FindCheckOutcome =
  { ok: true; checked: number; setAside: number; left: number } | { ok: false; error: string };

// The deadline is known for sure: a job whose deadline hasn't passed is never "closed" (the AI
// sometimes muddles dates); it's judged as a job, so it still needs its proof
export function trustDeadline(check: FindCheck, deadline: string | null, today: string): FindCheck {
  if (check.verdict === "closed" && deadline && deadline >= today) {
    return {
      ...check,
      verdict: "job",
      reason: `The AI thought it was closed, but the deadline (${deadline}) hasn't passed.`,
    };
  }
  return check;
}

const deadlineOf = (reading: unknown) => {
  const parsed = jobDraftSchema.safeParse(reading);
  if (!parsed.success) return null;
  return parsed.data.openEnded ? null : parsed.data.deadline || null;
};

// Found jobs still waiting that are past their deadline, or have no deadline and have waited too long,
// are set aside without asking the AI (no tokens)
async function setAsideStaleFinds(tenantId: string, today: string): Promise<number> {
  const db = tenantDb(tenantId);
  const waiting = await db.inboxItem.findMany({
    where: { state: "CHECK", jobSourceId: { not: null } },
    select: { id: true, reading: true, createdAt: true },
  });
  let count = 0;
  for (const item of waiting) {
    const why = staleFind(deadlineOf(item.reading), todayInNairobi(item.createdAt), today);
    if (!why) continue;
    await db.inboxItem.update({
      where: { id: item.id },
      data: { state: "DISCARDED", discardReason: "expired", aiCheckReason: why, decidedAt: new Date() },
    });
    count += 1;
  }
  return count;
}

// Jobs found by a source, read, waiting to be checked, and not looked at by the AI yet
function waitingUnchecked(tenantId: string) {
  return tenantDb(tenantId).inboxItem.findMany({
    where: { state: "CHECK", jobSourceId: { not: null }, aiCheckedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, reading: true, rawText: true, source: true, pageUrl: true, readError: true },
  });
}

export async function countUnchecked(tenantId: string): Promise<number> {
  return tenantDb(tenantId).inboxItem.count({
    where: { state: "CHECK", jobSourceId: { not: null }, aiCheckedAt: null },
  });
}

// Checks the next batch; the screen (or the morning run) calls it again until none are left
export async function checkNextFinds(tenantId: string, memberId: string | null): Promise<FindCheckOutcome> {
  const stopped = aiStopped(await getTokenBalance(tenantId));
  if (stopped === "paused") return { ok: false, error: "The AI is paused." };
  if (stopped) return { ok: false, error: "Your AI tokens have run out." };

  const today = todayInNairobi();
  const stale = await setAsideStaleFinds(tenantId, today);
  const all = await waitingUnchecked(tenantId);
  const db = tenantDb(tenantId);
  // A job whose page couldn't be read can't be confirmed: set aside
  const unreadable = all.filter((item) => item.readError || !jobDraftSchema.safeParse(item.reading).success);
  for (const item of unreadable) {
    await db.inboxItem.update({
      where: { id: item.id },
      data: {
        aiCheck: "unsure",
        aiCheckReason: "The advert couldn't be read.",
        aiCheckedAt: new Date(),
        state: "DISCARDED",
        discardReason: "unconfirmed",
        decidedAt: new Date(),
      },
    });
  }
  const batch = all.filter((item) => !unreadable.includes(item)).slice(0, FIND_CHECK_BATCH);
  const setAsideSoFar = stale + unreadable.length;
  if (!batch.length) return { ok: true, checked: unreadable.length, setAside: setAsideSoFar, left: 0 };

  const inputs = batch.map((item) => {
    const job = jobDraftSchema.parse(item.reading);
    return {
      title: job.title,
      company: job.company,
      deadline: job.openEnded ? null : job.deadline || null,
      summary: job.summary,
      source: item.source,
      pageUrl: item.pageUrl,
      advert: item.rawText,
    };
  });
  try {
    const { data, usage } = await checkFinds(inputs, today);
    if (usage) await recordUsage(tenantId, { feature: "Job sources check", memberId, ...usage });
    let setAside = setAsideSoFar;
    for (const [index, item] of batch.entries()) {
      const check = trustDeadline(data[index], inputs[index].deadline, today);
      const decision = decideFind(check, inputs[index].deadline, inputs[index].advert, today);
      const checked = { aiCheck: check.verdict, aiCheckedAt: new Date() };
      if (decision.keep) {
        await db.inboxItem.update({
          where: { id: item.id },
          data: {
            ...checked,
            aiCheckReason: check.reason || null,
            proofApply: decision.proof.apply,
            proofDeadline: decision.proof.deadlineLine || null,
            postedOn: decision.proof.posted || null,
          },
        });
      } else {
        setAside += 1;
        await db.inboxItem.update({
          where: { id: item.id },
          data: {
            ...checked,
            aiCheckReason: decision.reason || null,
            state: "DISCARDED",
            discardReason: decision.discardReason,
            decidedAt: new Date(),
          },
        });
      }
    }
    return {
      ok: true,
      checked: batch.length + unreadable.length,
      setAside,
      left: all.length - unreadable.length - batch.length,
    };
  } catch (error) {
    if (error instanceof AiUnavailableError) return { ok: false, error: error.message };
    throw error;
  }
}
