import { JOB_SOURCES_ON } from "@/modules/jobs/intake";
import "server-only";
import { fileStore } from "@/lib/storage";
import type { LinkResult } from "@/modules/ai/links";
import { SCAM_RISKS, type ScamRisk } from "@/modules/ai/poster-reading";
import { getTokenBalance } from "@/modules/ai/tokens.service";
import { getJobBoard } from "@/modules/jobs/jobs.public";
import { todayInNairobi } from "@/modules/jobs/jobs.rules";
import { jobDraftSchema, type JobInput } from "@/modules/jobs/jobs.schema";
import type { CurrentMember } from "@/modules/team/current-member";
import { assertCan, can } from "@/modules/team/permissions";
import type { AiScamOpinion } from "./inbox.flags";
import * as repo from "./inbox.repo";

// Everything the inbox screen needs, in plain data the browser can use

export type InboxState = "reading" | "check" | "approved" | "discarded";

export type InboxCard = {
  id: string;
  state: InboxState;
  // Null for a job a job source found on a web page: pageUrl is its advert
  posterUrl: string | null;
  pageUrl: string | null;
  // Our copy of a PDF advert, shown beside the details
  pdfUrl: string | null;
  // The AI check's verdict on a found job, and why
  aiCheck: string | null;
  aiCheckReason: string | null;
  // Lines copied from the advert by the AI check that prove it's real and open
  proofApply: string | null;
  proofDeadline: string | null;
  postedOn: string | null;
  posterName: string;
  source: string;
  rawText: string;
  // The text posted with the poster, and what happened to its links
  caption: string;
  links: LinkResult[];
  // "Job 2 of 3" when the poster listed several jobs; split-off jobs are read again from the first
  part: { index: number; total: number } | null;
  splitOff: boolean;
  aiScam: AiScamOpinion | null;
  job: JobInput | null;
  unsure: string[];
  checked: string[];
  readError: string | null;
  discardReason: string | null;
  jobSlug: string | null;
  decidedToday: boolean;
};

// About what one poster costs to read (measured on the sample batch): used for "≈ posters left"
export const TOKENS_PER_POSTER = 2030;

export async function loadInbox(member: CurrentMember) {
  assertCan(member, "postJobs");
  const tenantId = member.tenant.id;
  const now = new Date();
  const today = todayInNairobi(now);
  const [rows, board, tokens] = await Promise.all([
    repo.findInboxItems(tenantId, now),
    getJobBoard(tenantId),
    // Only the owner sees the token balance
    can(member, "seeMoney") ? getTokenBalance(tenantId) : Promise.resolve(null),
  ]);

  // Jobs from the same poster, first one first
  const groups = new Map<string, string[]>();
  for (const row of rows) {
    const root = row.splitFromId ?? row.id;
    groups.set(root, [...(groups.get(root) ?? []), row.id]);
  }
  const partOf = (row: (typeof rows)[number]) => {
    const group = groups.get(row.splitFromId ?? row.id) ?? [];
    return group.length > 1 ? { index: group.indexOf(row.id) + 1, total: group.length } : null;
  };

  // With the job scraper switched off, only what the team uploaded shows: the scraper's finds stay
  // saved, out of sight (and so are never read, which spends AI tokens)
  const cards: InboxCard[] = rows
    .filter((row) => JOB_SOURCES_ON || !row.jobSourceId)
    .map((row) => {
      const reading = row.reading ? jobDraftSchema.safeParse(row.reading) : null;
      return {
        id: row.id,
        state: row.state.toLowerCase() as InboxState,
        posterUrl: row.posterPath ? fileStore.publicUrl("job-posters", row.posterPath) : null,
        pageUrl: row.pageUrl,
        pdfUrl: row.advertPdfPath ? fileStore.publicUrl("job-adverts", row.advertPdfPath) : null,
        aiCheck: row.aiCheck,
        aiCheckReason: row.aiCheckReason,
        proofApply: row.proofApply,
        proofDeadline: row.proofDeadline,
        postedOn: row.postedOn,
        posterName: row.posterName,
        source: row.source,
        rawText: row.rawText,
        caption: row.caption,
        links: Array.isArray(row.links) ? (row.links as LinkResult[]) : [],
        part: partOf(row),
        splitOff: Boolean(row.splitFromId),
        aiScam: (SCAM_RISKS as readonly string[]).includes(row.scamRisk ?? "")
          ? { risk: row.scamRisk as ScamRisk, reason: row.scamReason ?? "" }
          : null,
        // A poster the AI couldn't read has an untitled job; the team types it in
        job: reading?.success ? reading.data : row.reading ? (row.reading as JobInput) : null,
        unsure: row.unsure,
        checked: row.checked,
        readError: row.readError,
        discardReason: row.discardReason,
        jobSlug: row.job?.slug ?? null,
        decidedToday: row.decidedAt ? todayInNairobi(row.decidedAt) === today : false,
      };
    });

  return {
    today,
    cards,
    liveJobs: board.jobs.map(({ title, company, postedDay }) => ({ title, company, postedDay })),
    tokens: tokens && {
      remaining: tokens.remaining,
      postersLeft: Math.floor(tokens.remaining / TOKENS_PER_POSTER),
      perPoster: TOKENS_PER_POSTER,
    },
  };
}

export type InboxData = Awaited<ReturnType<typeof loadInbox>>;
