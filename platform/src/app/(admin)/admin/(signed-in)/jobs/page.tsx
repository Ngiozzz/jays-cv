import type { Metadata } from "next";
import Link from "next/link";
import { JobRowActions } from "@/components/admin/jobs/JobRowActions";
import { JobStatusPill } from "@/components/admin/jobs/JobStatusPill";
import { NotAllowed } from "@/components/admin/NotAllowed";
import { Icon } from "@/components/icons/Icon";
import { DragHeader, SortableList, SortControl, SortedRows, SortHints } from "@/components/sort/SortedTable";
import { byNewest, bySoonest, byText } from "@/components/sort/sorting";
import { JobLogo } from "@/components/jobs/JobLogo";
import {
  daysUntil,
  deadlineLabel,
  jobRunway,
  OPEN_JOB_DAYS,
  postedLabel,
  todayInNairobi,
} from "@/modules/jobs/jobs.rules";
import { countByStatus, listJobs, type JobRow } from "@/modules/jobs/jobs.service";
import { BULK_INTAKE_ON } from "@/modules/jobs/intake";
import { requireMember } from "@/modules/team/current-member";
import { can } from "@/modules/team/permissions";

export const metadata: Metadata = { title: "Job Board" };

// Live jobs first. A job moves to the Archive by itself the day after it closes, so the board
// only shows what's on the website now (status keys stay as before, for old links).
const TABS = [
  { key: "published", label: "Live" },
  { key: "draft", label: "Drafts" },
  { key: "expired", label: "Archive" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const isTab = (value: unknown): value is TabKey => TABS.some((tab) => tab.key === value);

const SORTS = [
  byNewest("posted", "Date posted"),
  bySoonest("deadline", "Deadline"),
  byText("title", "Job title"),
  byText("company", "Company"),
  byText("category", "Category"),
  byText("status", "Status"),
];

export default async function JobsPage({ searchParams }: PageProps<"/admin/jobs">) {
  const member = await requireMember();
  if (!can(member, "postJobs")) return <NotAllowed what="jobs" />;

  const params = await searchParams;
  const tab: TabKey = isTab(params.status) ? params.status : "published";
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const jobs = await listJobs(member);
  const counts = countByStatus(jobs);
  const shown = jobs.filter((job) => job.shownAs === tab && matches(job, query));
  const today = todayInNairobi();
  const closedThisMonth = jobs.filter(
    (job) => job.shownAs === "expired" && job.deadline?.slice(0, 7) === today.slice(0, 7),
  ).length;

  return (
    <>
      {params.deleted && <p className="notice">Job deleted.</p>}
      <div className="board-actions">
        <Link className="btn btn-primary" href="/admin/jobs/new">
          <Icon name="plus" size={18} />
          Post a job
        </Link>
        {BULK_INTAKE_ON && (
          <Link className="btn btn-ghost" href="/admin/inbox">
            <Icon name="inbox" size={18} />
            Bulk post jobs
          </Link>
        )}
        {BULK_INTAKE_ON && can(member, "manageJobSources") && (
          <Link className="btn btn-ghost" href="/admin/job-sources">
            <Icon name="globe" size={18} />
            Job sources
          </Link>
        )}
      </div>
      <SortableList listId="admin-jobs" options={SORTS} fallback={{ key: "posted", dir: "desc" }}>
        <section className="panel">
          <div className="table-tools">
            <nav className="tabs" aria-label="Filter by status">
              {TABS.map(({ key, label }) => (
                <Link key={key} href={tabHref(key, query)} aria-current={key === tab ? "page" : undefined}>
                  {label}
                  <span>{counts[key]}</span>
                </Link>
              ))}
            </nav>
            <form className="table-search" role="search">
              {tab !== "published" && <input type="hidden" name="status" value={tab} />}
              <label className="sr-only" htmlFor="jobs-q">
                Search jobs
              </label>
              <Icon name="search" />
              <input
                type="search"
                id="jobs-q"
                name="q"
                defaultValue={query}
                placeholder="Search title, company, location…"
              />
            </form>
            <SortControl />
          </div>
          {tab === "expired" && (
            <p className="archive-note">
              <Icon name="clock" />
              <span>
                Closed jobs move here by themselves the day after they close
                {closedThisMonth > 0 && (
                  <>
                    {" "}
                    · <b>{closedThisMonth}</b> closed this month
                  </>
                )}
                . They&apos;re off the jobs list, and their page tells visitors the job has closed. Re-open one, or copy
                it when the company advertises the same role again.
              </span>
            </p>
          )}
          <div className="table-wrap-admin">
            <table className="admin-table">
              <thead>
                <tr>
                  <DragHeader />
                  <th>Job</th>
                  <th className="col-cat">Category</th>
                  <th>Deadline</th>
                  <th>Status</th>
                  <th>Posted</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.length ? (
                  <SortedRows
                    rows={shown.map((job) => ({
                      id: job.id,
                      values: {
                        posted: job.shownAs === "draft" ? null : job.postedDay,
                        deadline: job.deadline,
                        title: job.title,
                        company: job.company,
                        category: job.category,
                        status: job.shownAs,
                      },
                      cells: <JobCells job={job} today={today} />,
                    }))}
                  />
                ) : (
                  <tr>
                    <td colSpan={6} className="table-empty">
                      {query ? "No jobs match." : EMPTY[tab]} <Link href="/admin/jobs/new">Post a job</Link>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <SortHints />
        </section>
      </SortableList>
    </>
  );
}

function JobCells({ job, today }: { job: JobRow; today: string }) {
  const deadline = deadlineLabel(job.deadline, today);
  // The job's runway: how much of the time between posting and the deadline has gone
  const runway = job.shownAs === "published" ? jobRunway(job.deadline, job.postedDay, today) : null;
  // Open until filled: it closes by itself, and can be kept open once it's near the end (or closed)
  const canKeepOpen =
    job.openEnded && job.status === "PUBLISHED" && job.deadline !== null && daysUntil(job.deadline, today) <= 7;
  return (
    <>
      <td>
        <div className="cell-job">
          <JobLogo company={job.company || job.title} logoUrl={job.logoUrl} />
          <div>
            <Link href={`/admin/jobs/${job.id}`}>{job.title}</Link>
            <small>{[job.company, job.location].filter(Boolean).join(" · ") || "Details not added yet"}</small>
          </div>
        </div>
      </td>
      <td className="cell-muted col-cat">{job.category || "None"}</td>
      <td>
        <span className={`deadline ${deadline.tone}`}>{deadline.text}</span>
        {job.openEnded && job.shownAs === "published" && (
          <small
            className="deadline-note"
            title={`Open until filled: it closes by itself ${OPEN_JOB_DAYS} days after posting`}
          >
            No deadline: closes by itself
          </small>
        )}
        {runway && (
          <span className={runway.open ? "runway open" : runway.soon ? "runway soon" : "runway"} aria-hidden="true">
            {!runway.open && <span style={{ width: `${runway.usedPct}%` }} />}
          </span>
        )}
      </td>
      <td>
        <JobStatusPill status={job.shownAs} />
      </td>
      <td className="cell-muted">{job.shownAs === "draft" ? "Not yet" : postedLabel(job.postedDay, today)}</td>
      <td>
        <JobRowActions
          jobId={job.id}
          title={job.title}
          shownAs={job.shownAs}
          canKeepOpen={canKeepOpen}
          openEnded={job.openEnded}
        />
      </td>
    </>
  );
}

function matches(job: JobRow, query: string): boolean {
  if (!query) return true;
  return `${job.title} ${job.company} ${job.location} ${job.category}`.toLowerCase().includes(query.toLowerCase());
}

const EMPTY: Record<TabKey, string> = {
  published: "No jobs on the website right now.",
  draft: "No drafts.",
  expired: "No closed jobs yet.",
};

function tabHref(tab: TabKey, query: string): string {
  const params = new URLSearchParams();
  if (tab !== "published") params.set("status", tab);
  if (query) params.set("q", query);
  const search = params.toString();
  return search ? `/admin/jobs?${search}` : "/admin/jobs";
}
