import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotAllowed } from "@/components/admin/NotAllowed";
import { JobEditor } from "@/components/admin/jobs/JobEditor";
import { PublishedView } from "@/components/admin/jobs/PublishedView";
import { Icon } from "@/components/icons/Icon";
import { env } from "@/lib/env";
import { aiPretendMode } from "@/modules/ai/claude";
import {
  closingDay,
  daysLeftText,
  displayStatus,
  formatDay,
  postedLabel,
  todayInNairobi,
} from "@/modules/jobs/jobs.rules";
import { getJob, toJobInput } from "@/modules/jobs/jobs.service";
import { channelPost } from "@/modules/jobs/jobs.share";
import { posterUrl } from "@/modules/jobs/poster.service";
import { listCompanies } from "@/modules/jobs/companies.service";
import { requireMember } from "@/modules/team/current-member";
import { can } from "@/modules/team/permissions";

export const metadata: Metadata = { title: "Edit job" };

export default async function EditJobPage({ params, searchParams }: PageProps<"/admin/jobs/[id]">) {
  const member = await requireMember();
  if (!can(member, "postJobs")) return <NotAllowed what="jobs" />;

  const [{ id }, { saved, reopen }] = await Promise.all([params, searchParams]);
  const job = await getJob(member, id);
  if (!job) notFound();

  const input = toJobInput(job);
  const [poster, companies] = await Promise.all([posterUrl(member.tenant.id, job.id), listCompanies(member)]);
  const today = todayInNairobi();
  const postedDay = todayInNairobi(job.postedAt);
  const keptOpenDay = job.keptOpenAt ? todayInNairobi(job.keptOpenAt) : null;
  const status = displayStatus(
    {
      status: job.status,
      deadline: closingDay(
        input.deadline,
        todayInNairobi(job.postedAt),
        job.keptOpenAt ? todayInNairobi(job.keptOpenAt) : null,
      ),
    },
    today,
  );
  const links = { job: `${env.APP_URL}/jobs/${job.slug}`, services: `${env.APP_URL}/services` };

  // Just published: its own page, with the post for the WhatsApp channel (the editor is a click away)
  if (saved === "published" && status === "published") {
    const closesDay = closingDay(input.deadline, postedDay, keptOpenDay);
    return (
      <PublishedView
        jobId={job.id}
        title={input.title}
        company={input.company}
        closes={
          input.openEnded
            ? `Open until filled, comes off on ${formatDay(closesDay)}`
            : `Closes ${formatDay(closesDay)} (${daysLeftText(closesDay, today)})`
        }
        publicUrl={links.job}
        posterUrl={poster}
        channelPost={channelPost(input, links)}
      />
    );
  }

  return (
    <>
      {saved === "updated" && (
        <p className="saved-line" role="status">
          <Icon name="check" size={16} />
          Changes saved. The website shows them now.
        </p>
      )}
      {saved === "draft" && <p className="notice">Saved as a draft. It isn&apos;t on the website yet.</p>}
      {reopen && status === "expired" && (
        <p className="notice">
          This job has closed. Set a new deadline in step 4 (or tick &quot;Open until filled&quot;), then save to put it
          back on the website.
        </p>
      )}
      {/* key: a fresh form after each save, so it shows exactly what was stored */}
      <JobEditor
        key={job.updatedAt.toISOString()}
        jobId={job.id}
        initial={input}
        status={status}
        today={today}
        posterUrl={poster}
        aiPretend={aiPretendMode}
        companies={companies.map(({ name, logoUrl }) => ({ name, logoUrl }))}
        autoCloseDay={closingDay(null, postedDay, keptOpenDay)}
        publicUrl={links.job}
        postedText={job.status === "PUBLISHED" ? `Posted ${postedLabel(postedDay, today).toLowerCase()}` : null}
      />
    </>
  );
}
