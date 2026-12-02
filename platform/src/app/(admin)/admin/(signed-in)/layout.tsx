import { Suspense, type ReactNode } from "react";
import { AdminFrame, type FrameNavItem } from "@/components/admin/AdminFrame";
import { AdminFrameSkeleton } from "@/components/admin/AdminFrameSkeleton";
import { ADMIN_NAV } from "@/components/admin/admin-nav";
import { aiDownStatus, type AiDown } from "@/modules/ai/ai-status";
import { aiIsUp } from "@/modules/ai/claude";
import { can } from "@/modules/team/permissions";
import { BULK_INTAKE_ON, BULK_INTAKE_PATHS } from "@/modules/jobs/intake";
import { requireMember, type CurrentMember } from "@/modules/team/current-member";

// Everything here needs a signed-in, active team member. The session is read at request time,
// so the shell streams in behind Suspense; each page also checks access itself.
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <div className="admin">
      <Suspense fallback={<AdminFrameSkeleton />}>
        <Shell>{children}</Shell>
      </Suspense>
    </div>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const [member, aiDown] = await Promise.all([requireMember(), currentAiDown()]);
  return (
    <AdminFrame nav={visibleNav(member)} user={frameUser(member)} canRequestTokens={can(member, "requestTokens")}>
      {aiDown && <AiDownBanner down={aiDown} />}
      {children}
    </AdminFrame>
  );
}

// The AI account stopped answering (key refused or no credit): everyone signed in sees it, so it
// gets fixed before customers notice
function AiDownBanner({ down }: { down: AiDown }) {
  const since = down.since.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Nairobi",
  });
  return (
    <p className="notice notice-error" role="alert">
      The AI is switched off since {since}: {down.reason}. Reading posters, the morning job check, writers&apos; AI help
      and paid CV checks are paused, and customers can&apos;t pay for a CV check until it&apos;s back. Ask the developer
      to fix the AI account. Everything comes back on by itself once it&apos;s fixed.
    </p>
  );
}

function visibleNav(member: CurrentMember): FrameNavItem[] {
  return ADMIN_NAV.filter((item) => !item.permission || can(member, item.permission))
    .filter((item) => BULK_INTAKE_ON || !BULK_INTAKE_PATHS.includes(item.href))
    .map(({ href, label, icon, group, phase }) => ({ href, label, icon, group, phase }));
}

function frameUser(member: CurrentMember) {
  // Letters only, so "Jay (test)" becomes "JT"
  const initials = member.name
    .replace(/[^A-Za-z ]/g, "")
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return { name: member.name, roleLabel: member.role === "OWNER" ? "Owner" : "Writer", initials, image: member.image };
}

// Down, and still down: while it's marked down, a quick test now and then (see aiIsUp) clears the
// banner by itself once the developer has fixed the account
async function currentAiDown(): Promise<AiDown | null> {
  try {
    return (await aiIsUp()) ? null : await aiDownStatus();
  } catch {
    return null;
  }
}
