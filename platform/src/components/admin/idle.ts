// How long a team member can be away from the admin before they're signed out, and the
// warning before it happens. The server session (src/lib/auth.ts) lasts the same time, so a
// closed tab or a laptop left asleep is signed out too, not only an open tab.
export const IDLE_MINUTES = 60;
export const IDLE_MS = IDLE_MINUTES * 60_000;
export const WARN_MS = 2 * 60_000;
// While someone is busy on one screen (typing a long CV), tell the server they're still here
export const KEEP_ALIVE_MS = 5 * 60_000;
// Shared by every open admin tab, so working in one tab keeps the others signed in
export const LAST_ACTIVE_KEY = "admin-last-active";

export type IdleState = { kind: "active" } | { kind: "warn"; leftMs: number } | { kind: "out" };

export function idleState(lastActive: number, now: number): IdleState {
  const left = lastActive + IDLE_MS - now;
  if (left <= 0) return { kind: "out" };
  if (left <= WARN_MS) return { kind: "warn", leftMs: left };
  return { kind: "active" };
}

// 1:59, 0:05
export function countdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
