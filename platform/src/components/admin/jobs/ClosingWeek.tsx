"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Foldable, unfold } from "@/components/admin/Foldable";
import { useStoredChoice } from "@/components/admin/stored-choice";
import { Icon } from "@/components/icons/Icon";

export type ClosingJob = { id: string; title: string; company: string; deadline: string; daysLeft: number };

const VIEWS = ["calendar", "list"] as const;
const DAYS = 8; // today and the next 7

const dayOf = (iso: string) => new Date(`${iso}T00:00:00Z`);
const addDays = (iso: string, n: number) => {
  const d = dayOf(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dayName = (iso: string, n: number) =>
  n === 0
    ? "Today"
    : n === 1
      ? "Tomorrow"
      : dayOf(iso).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
const shortDate = (iso: string) =>
  dayOf(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const leftText = (n: number) => (n === 0 ? "Closes today" : n === 1 ? "1 day left" : `${n} days left`);
// Two days or fewer is urgent
const urgent = (n: number) => n <= 2;

// Job board: the live jobs that come off the website in the next 7 days, as a week calendar or a list
export function ClosingWeek({ jobs, today, onLiveTab }: { jobs: ClosingJob[]; today: string; onLiveTab: boolean }) {
  const [view, setView] = useStoredChoice("jobs:closing-view", VIEWS, "calendar");
  const router = useRouter();

  // "See all by closing date": the list below, Live tab, sorted by closing date
  const seeAll = (event: React.MouseEvent) => {
    event.preventDefault();
    try {
      localStorage.setItem("jaycvs:sort:admin-jobs", JSON.stringify({ key: "deadline", dir: "asc" }));
    } catch {}
    window.dispatchEvent(new Event("jaycvs:sort"));
    unfold("jobs:all");
    if (onLiveTab) document.getElementById("all-jobs")?.scrollIntoView({ behavior: "smooth" });
    else router.push("/admin/jobs#all-jobs");
  };

  const head = (
    <>
      <h2>Closing this week</h2>
      <span className="fold-sum">
        {jobs.length === 0
          ? "Nothing closes in the next 7 days"
          : `${jobs.length} ${jobs.length === 1 ? "job closes" : "jobs close"} in the next 7 days`}
      </span>
    </>
  );

  return (
    <Foldable id="closing-week" storeKey="jobs:closing" head={head}>
      <div className="closing-bar">
        <p>
          Each job comes off the website by itself on its closing day. Open one to change its deadline if the company is
          still hiring.
        </p>
        <div className="closing-side">
          <Link href="/admin/jobs#all-jobs" onClick={seeAll}>
            See all by closing date
          </Link>
          <div className="views" role="group" aria-label="Show as">
            <button type="button" aria-pressed={view === "calendar"} onClick={() => setView("calendar")}>
              <Icon name="grid" size={16} />
              Calendar
            </button>
            <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>
              <Icon name="list" size={16} />
              List
            </button>
          </div>
        </div>
      </div>

      {view === "calendar" ? (
        <div className="week">
          {Array.from({ length: DAYS }, (_, n) => {
            const iso = addDays(today, n);
            const closing = jobs.filter((job) => job.deadline === iso);
            const date = dayOf(iso);
            return (
              <div key={iso} className={`week-day${n === 0 ? " is-today" : ""}${closing.length ? "" : " is-quiet"}`}>
                <div>
                  <div className="week-name">{dayName(iso, n)}</div>
                  <div className="week-date">
                    <b>{date.getUTCDate()}</b>
                    <span>{date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</span>
                  </div>
                </div>
                {closing.length ? (
                  closing.map((job) => (
                    <Link
                      key={job.id}
                      href={`/admin/jobs/${job.id}`}
                      className={urgent(job.daysLeft) ? "closer is-urgent" : "closer"}
                      title={`${job.title} · ${job.company}`}
                    >
                      <b>{job.title}</b>
                      <small>{job.company}</small>
                      <em>Change deadline</em>
                    </Link>
                  ))
                ) : (
                  <span className="week-none">Nothing closes</span>
                )}
              </div>
            );
          })}
        </div>
      ) : jobs.length ? (
        <div className="soon-list">
          {jobs.map((job) => (
            <Link
              key={job.id}
              href={`/admin/jobs/${job.id}`}
              className={urgent(job.daysLeft) ? "soon is-urgent" : "soon"}
            >
              <span className="soon-day">
                <b>{dayName(job.deadline, job.daysLeft)}</b>
                {shortDate(job.deadline)}
              </span>
              <span className="soon-left">{leftText(job.daysLeft)}</span>
              <span className="soon-job">
                <b>{job.title}</b>
                <small>{job.company}</small>
              </span>
              <span className="btn btn-ghost btn-sm">Change deadline</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="soon-empty">Nothing closes in the next 7 days.</p>
      )}
    </Foldable>
  );
}
