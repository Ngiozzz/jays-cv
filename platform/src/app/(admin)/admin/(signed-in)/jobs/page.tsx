import type { Metadata } from "next";
import Link from "next/link";
import { Foldable } from "@/components/admin/Foldable";
import { ClosingWeek, type ClosingJob } from "@/components/admin/jobs/ClosingWeek";
import { JobRowActions } from "@/components/admin/jobs/JobRowActions";
import { JobTabs } from "@/components/admin/jobs/JobTabs";
import { NotAllowed } from "@/components/admin/NotAllowed";
import { Icon } from "@/components/icons/Icon";
import { DragHeader, SortableList, SortControl, SortedRows, SortHints } from "@/components/sort/SortedTable";
import { byNewest, bySoonest, byText } from "@/components/sort/sorting";
import { JobLogo } from "@/components/jobs/JobLogo";
import { daysUntil, jobRunway, OPEN_JOB_DAYS, postedLabel, todayInNairobi } from "@/modules/jobs/jobs.rules";
import { countByStatus, listJobs, type JobRow } from "@/modules/jobs/jobs.service";
import { JOB_SOURCES_ON } from "@/modules/jobs/intake";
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
  bySoonest("deadline", "Closing date"),
  byNewest("posted", "Date posted"),
  byText("title", "Job title"),
  byText("company", "Company"),
  byText("category", "Category"),
];

const shortDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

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

  // Live jobs that come off the website in the next 7 days (today included), soonest first
  const closing: ClosingJob[] = jobs
    .flatMap((job) => {
      if (job.shownAs !== "published" || job.deadline === null) return [];
      const left = daysUntil(job.deadline, today);
      if (left < 0 || left > 7) return [];
      return [{ id: job.id, title: job.title, company: job.company, deadline: job.deadline, daysLeft: left }];
    })
    .sort((a, b) => a.daysLeft - b.daysLeft || a.title.localeCompare(b.title));

  return (
    <>
      {params.deleted && <p className="notice">Job deleted.</p>}
      <div className="page-bar">
        <p className="jobs-summary">
          <b>{counts.published}</b> live on the website
          {closing.length > 0 && (
            <span className="jobs-summary-warn">
              {" "}
              · {closing.length} close{closing.length === 1 ? "s" : ""} this week
            </span>
          )}{" "}
          · {counts.expired} in the Archive
        </p>
        <div className="page-actions">
          {JOB_SOURCES_ON && can(member, "manageJobSources") && (
            <Link className="btn btn-ghost" href="/admin/job-sources">
              <Icon name="globe" size={18} />
              Job sources
            </Link>
          )}
          <Link className="btn btn-ghost" href="/admin/inbox">
            <Icon name="inbox" size={18} />
            Bulk post
          </Link>
          <Link className="btn btn-primary" href="/admin/jobs/new">
            <Icon name="plus" size={18} />
            Post a job
          </Link>
        </div>
      </div>

      <ClosingWeek jobs={closing} today={today} onLiveTab={tab === "published"} />

      <SortableList listId="admin-jobs" options={SORTS} fallback={{ key: "deadline", dir: "asc" }}>
        <Foldable
          id="all-jobs"
          storeKey="jobs:all"
          head={
            <>
              <h2>All jobs</h2>
              <span className="fold-sum">
                {counts.published} live · {counts.draft} {counts.draft === 1 ? "draft" : "drafts"} · {counts.expired} in
                the Archive
              </span>
            </>
          }
        >
          <div className="table-tools jobs-tools">
            <JobTabs
              tabs={TABS.map(({ key, label }) => ({
                key,
                label,
                href: tabHref(key, query),
                count: counts[key],
                current: key === tab,
              }))}
            />
            <form className="table-search" role="search">
              {tab !== "published" && <input type="hidden" name="status" value={tab} />}
              <label className="sr-only" htmlFor="jobs-q">
                Search jobs
              </label>
              <Icon name="search" />
              <input type="search" id="jobs-q" name="q" defaultValue={query} placeholder="Search jobs" />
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
                . Their page tells visitors the job has closed. Re-open one, or copy it when the company advertises the
                same role again.
              </span>
            </p>
          )}
          <div className="table-wrap-admin jobs-list">
            <table className="admin-table jobs-table">
              <thead>
                <tr>
                  <DragHeader />
                  <th>Job</th>
                  <th className="col-left">
                    {tab === "expired" ? "Closed" : tab === "draft" ? "Closes" : "Time left"}
                  </th>
                  <th className="col-posted">Posted</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.length ? (
                  <SortedRows
                    openOnClick
                    rows={shown.map((job) => ({
                      id: job.id,
                      values: {
                        posted: job.shownAs === "draft" ? null : job.postedDay,
                        deadline: job.deadline,
                        title: job.title,
                        company: job.company,
                        category: job.category,
                      },
                      cells: <JobCells job={job} today={today} />,
                    }))}
                  />
                ) : (
                  <tr>
                    <td colSpan={5} className="table-empty">
                      {query ? "No jobs match your search." : EMPTY[tab]} <Link href="/admin/jobs/new">Post a job</Link>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <SortHints />
        </Foldable>
      </SortableList>
    </>
  );
}

function JobCells({ job, today }: { job: JobRow; today: string }) {
  // Open until filled: it closes by itself, and can be kept open once it's near the end (or closed)
  const canKeepOpen =
    job.openEnded && job.status === "PUBLISHED" && job.deadline !== null && daysUntil(job.deadline, today) <= 7;
  // "Not specified" (a poster without a place) says nothing here, so it's left out
  const meta = [job.company, job.location, job.category].filter((part) => part && part !== "Not specified");
  return (
    <>
      <td>
        <div className="cell-job">
          <JobLogo company={job.company || job.title} logoUrl={job.logoUrl} />
          <div>
            <Link href={`/admin/jobs/${job.id}`}>{job.title}</Link>
            <small>{meta.length ? meta.join(" · ") : "Details not added yet"}</small>
          </div>
        </div>
      </td>
      <td className="col-left">
        <TimeLeft job={job} today={today} />
      </td>
      <td className="cell-muted col-posted">
        {job.shownAs === "draft" ? "Not yet" : postedLabel(job.postedDay, today)}
      </td>
      <td>
        <JobRowActions
          jobId={job.id}
          slug={job.slug}
          title={job.title}
          shownAs={job.shownAs}
          canKeepOpen={canKeepOpen}
          openEnded={job.openEnded}
        />
      </td>
    </>
  );
}

// How long a job has left on the website, with the line of how much of its time has gone
function TimeLeft({ job, today }: { job: JobRow; today: string }) {
  if (job.shownAs === "expired")
    return <span className="closed-stamp">{job.deadline ? `Closed ${shortDay(job.deadline)}` : "Closed"}</span>;
  if (!job.deadline) return <span className="cell-muted">No deadline set</span>;
  if (job.shownAs === "draft") return <span className="cell-muted">{shortDay(job.deadline)}</span>;

  const left = daysUntil(job.deadline, today);
  const runway = jobRunway(job.deadline, job.postedDay, today);
  const tone = left <= 2 ? " is-urgent" : left <= 7 ? " is-soon" : "";
  return (
    <div className={`time-left${tone}`}>
      <b>{left === 0 ? "Closes today" : left === 1 ? "1 day left" : `${left} days left`}</b>
      {!runway.open && (
        <span className="time-runway" aria-hidden="true">
          <span style={{ width: `${runway.usedPct}%` }} />
        </span>
      )}
      <small
        title={job.openEnded ? `Open until filled: it closes by itself ${OPEN_JOB_DAYS} days after posting` : undefined}
      >
        {job.openEnded ? `No deadline · closes ${shortDay(job.deadline)}` : `Closes ${shortDay(job.deadline)}`}
      </small>
    </div>
  );
}

function matches(job: JobRow, query: string): boolean {
  if (!query) return true;
  return `${job.title} ${job.company} ${job.location} ${job.category}`.toLowerCase().includes(query.toLowerCase());
}

const EMPTY: Record<TabKey, string> = {
  published: "No jobs on the website right now.",
  draft: "No drafts. Jobs you save without publishing wait here.",
  expired: "No closed jobs yet.",
};

function tabHref(tab: TabKey, query: string): string {
  const params = new URLSearchParams();
  if (tab !== "published") params.set("status", tab);
  if (query) params.set("q", query);
  const search = params.toString();
  return search ? `/admin/jobs?${search}` : "/admin/jobs";
}
