import type { Metadata } from "next";
import { IntakePaused } from "@/components/admin/IntakePaused";
import { NotAllowed } from "@/components/admin/NotAllowed";
import { BULK_INTAKE_ON } from "@/modules/jobs/intake";
import { InboxBoard } from "@/components/admin/inbox/InboxBoard";
import { env } from "@/lib/env";
import { aiPretendMode } from "@/modules/ai/claude";
import { SAMPLE_POSTER_FILES } from "@/modules/ai/pretend-readings";
import { loadInbox } from "@/modules/inbox/inbox.view";
import { listCompanies } from "@/modules/jobs/companies.service";
import { requireMember } from "@/modules/team/current-member";
import { can } from "@/modules/team/permissions";

export const metadata: Metadata = { title: "Bulk post jobs" };

export default async function JobsInboxPage({ searchParams }: PageProps<"/admin/inbox">) {
  const member = await requireMember();
  if (!can(member, "postJobs")) return <NotAllowed what="the jobs inbox" />;
  if (!BULK_INTAKE_ON) return <IntakePaused what="Bulk post" />;
  const [data, companies, params] = await Promise.all([loadInbox(member), listCompanies(member), searchParams]);
  return (
    <InboxBoard
      data={data}
      companies={companies.map(({ name, logoUrl }) => ({ name, logoUrl }))}
      siteUrl={env.APP_URL}
      aiPretend={aiPretendMode}
      sampleFiles={SAMPLE_POSTER_FILES}
      initialId={typeof params.item === "string" ? params.item : null}
    />
  );
}
