import type { Metadata } from "next";
import { NotAllowed } from "@/components/admin/NotAllowed";
import { JobEditor } from "@/components/admin/jobs/JobEditor";
import { aiPretendMode } from "@/modules/ai/claude";
import { listCompanies } from "@/modules/jobs/companies.service";
import { addDays, OPEN_JOB_DAYS, todayInNairobi } from "@/modules/jobs/jobs.rules";
import { EMPTY_JOB, type JobInput } from "@/modules/jobs/jobs.schema";
import { getJob, toJobInput } from "@/modules/jobs/jobs.service";
import { requireMember } from "@/modules/team/current-member";
import { can } from "@/modules/team/permissions";

export const metadata: Metadata = { title: "Post a job" };

export default async function NewJobPage({ searchParams }: PageProps<"/admin/jobs/new">) {
  const member = await requireMember();
  if (!can(member, "postJobs")) return <NotAllowed what="jobs" />;
  const { copy } = await searchParams;
  const [companies, original] = await Promise.all([
    listCompanies(member),
    typeof copy === "string" ? getJob(member, copy) : null,
  ]);
  // "Copy as a new job" from the Archive: everything but the deadline, which the new advert sets
  const today = todayInNairobi();
  const initial: JobInput = original ? { ...toJobInput(original), deadline: null, openEnded: false } : EMPTY_JOB;
  return (
    <>
      {original && (
        <p className="notice">
          Copied from &quot;{original.title}&quot;. Check the details against the new advert, set its deadline, then
          publish. The poster isn&apos;t copied.
        </p>
      )}
      <JobEditor
        jobId={null}
        initial={initial}
        status="new"
        today={today}
        posterUrl={null}
        aiPretend={aiPretendMode}
        companies={companies.map(({ name, logoUrl }) => ({ name, logoUrl }))}
        autoCloseDay={addDays(today, OPEN_JOB_DAYS)}
      />
    </>
  );
}
