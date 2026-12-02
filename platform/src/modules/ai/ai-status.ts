import "server-only";
import { db } from "@/lib/db";

// Whether the AI account is answering, for the whole app (one API key serves every business).
// Set when the API refuses the key or the account has no credit; cleared by the next answer.
// While it's set, admin shows a banner and paid CV checks don't send an M-Pesa prompt.

const ID = "ai";
// While the AI is down, at most one test request every few minutes checks whether it's back
export const PROBE_EVERY_MS = 5 * 60_000;

export type AiDown = { since: Date; reason: string; checkedAt: Date | null };

export async function aiDownStatus(): Promise<AiDown | null> {
  const row = await db.aiStatus.findUnique({ where: { id: ID } });
  return row?.downSince ? { since: row.downSince, reason: row.reason, checkedAt: row.checkedAt } : null;
}

export async function markAiDown(reason: string): Promise<void> {
  const now = new Date();
  await db.aiStatus.upsert({
    where: { id: ID },
    create: { id: ID, downSince: now, reason, checkedAt: now },
    update: { reason, checkedAt: now },
  });
  // Keep the first moment it went down
  await db.aiStatus.updateMany({ where: { id: ID, downSince: null }, data: { downSince: now } });
}

export async function markAiUp(): Promise<void> {
  await db.aiStatus.updateMany({
    where: { id: ID, downSince: { not: null } },
    data: { downSince: null, reason: "", checkedAt: new Date() },
  });
}

// Only one request gets to test the AI per few minutes: true if this one may
export async function claimProbe(now = new Date()): Promise<boolean> {
  const { count } = await db.aiStatus.updateMany({
    where: {
      id: ID,
      downSince: { not: null },
      OR: [{ checkedAt: null }, { checkedAt: { lte: new Date(now.getTime() - PROBE_EVERY_MS) } }],
    },
    data: { checkedAt: now },
  });
  return count === 1;
}
