"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import { StageTrack } from "@/components/site/StageTrack";
import { Icon } from "@/components/icons/Icon";
import {
  NO_FILTERS,
  countBy,
  boardPlaces,
  filterJobs,
  type BoardFilters,
  type BoardListing,
} from "@/modules/jobs/board-filter";
import { isCounty } from "@/modules/jobs/counties";
import { daysUntil } from "@/modules/jobs/jobs.rules";
import { SortMenu, useSortState } from "@/components/sort/SortMenu";
import { byNewest, bySoonest, byText, sortItems } from "@/components/sort/sorting";
import { JobRow } from "./JobRow";

// Visitors sort the same way as the team does in admin (no custom order on the website)
const SORTS = [
  byNewest("posted", "Date posted"),
  bySoonest("closing", "Closing date"),
  byText("title", "Job title"),
  byText("company", "Company"),
];

type Props = {
  jobs: BoardListing[];
  today: string;
  channelLink: string | null;
  draftTime: string;
  initial?: BoardFilters;
};

// The Find a job page. All open jobs arrive with the page (good for Google); filtering happens
// here in the browser, instantly, and the address bar keeps the search so it can be shared.
export function JobsBrowser({ jobs, today, channelLink, draftTime, initial = NO_FILTERS }: Props) {
  const [filters, setFilters] = useState<BoardFilters>(initial);
  const set = (patch: Partial<BoardFilters>) => setFilters((current) => ({ ...current, ...patch }));

  const places = useMemo(() => boardPlaces(jobs), [jobs]);
  const categories = useMemo(() => countBy(jobs, "category"), [jobs]);
  const types = useMemo(() => countBy(jobs, "type"), [jobs]);
  const closingSoon = useMemo(
    () => jobs.filter((job) => job.deadline && daysUntil(job.deadline, today) <= 7).length,
    [jobs, today],
  );

  useEffect(() => {
    const params = new URLSearchParams();
    if (filters.q.trim()) params.set("q", filters.q.trim());
    if (filters.loc) params.set("loc", filters.loc);
    if (filters.cat) params.set("cat", filters.cat);
    const search = params.toString();
    window.history.replaceState(null, "", search ? `?${search}` : window.location.pathname);
  }, [filters.q, filters.loc, filters.cat]);

  const [sort, setSort] = useSortState("public-jobs", SORTS, { key: "posted", dir: "desc" });
  const shown = useMemo(
    () =>
      sortItems(filterJobs(jobs, filters, today), sort, (job, key) =>
        key === "posted" ? job.postedDay : key === "closing" ? job.deadline : key === "title" ? job.title : job.company,
      ),
    [jobs, filters, today, sort],
  );
  const filtered = Boolean(filters.q || filters.loc || filters.cat || filters.types.length || filters.soon);
  const categoryNames = Object.keys(categories)
    .filter(Boolean)
    .sort((a, b) => categories[b] - categories[a] || a.localeCompare(b));

  const categoryButtons = (
    <>
      <CategoryButton label="All jobs" count={jobs.length} pressed={!filters.cat} onClick={() => set({ cat: "" })} />
      {/* Jobs saved without a category only count under "All jobs" */}
      {categoryNames.map((category) => (
        <CategoryButton
          key={category}
          label={category}
          count={categories[category]}
          pressed={filters.cat === category}
          onClick={() => set({ cat: category })}
        />
      ))}
    </>
  );
  const otherFilters = (
    <>
      <div>
        <p className="f-label">Job type</p>
        <div className="checks">
          {Object.keys(types)
            .sort()
            .map((type) => (
              <label key={type} className="check">
                <input
                  type="checkbox"
                  checked={filters.types.includes(type)}
                  onChange={(event) =>
                    set({
                      types: event.target.checked ? [...filters.types, type] : filters.types.filter((t) => t !== type),
                    })
                  }
                />
                {type} <span>{types[type]}</span>
              </label>
            ))}
        </div>
      </div>
      <div>
        <p className="f-label">Deadline</p>
        <label className="check">
          <input type="checkbox" checked={filters.soon} onChange={(event) => set({ soon: event.target.checked })} />
          Closing within 7 days <span>{closingSoon}</span>
        </label>
      </div>
    </>
  );

  return (
    <>
      <section className="page-hero jobs-hero">
        <div className="container rise">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span>/</span>
            <span>Find a job</span>
          </nav>
          <h1>Find a job in Kenya</h1>
          <p className="lead">
            Vacancies from across Kenya, checked and posted by our team every day. Find one, then make sure your CV is
            ready for it.
          </p>
          <form className="finder" role="search" onSubmit={(event: FormEvent) => event.preventDefault()}>
            <label className="field">
              <Icon name="search" />
              <span className="sr-only">Keyword</span>
              <input
                type="search"
                value={filters.q}
                onChange={(event) => set({ q: event.target.value })}
                placeholder="Job title, company or keyword"
                autoComplete="off"
              />
            </label>
            <label className="field">
              <Icon name="pin" />
              <span className="sr-only">County</span>
              <select value={filters.loc} onChange={(event) => set({ loc: event.target.value })}>
                <option value="">All of Kenya</option>
                {places.map((place) => (
                  <option key={place} value={place}>
                    {isCounty(place) ? `${place} County` : place}
                  </option>
                ))}
              </select>
              <Icon name="chevron-down" size={16} />
            </label>
            <button className="btn btn-primary btn-lg" type="submit">
              Search
            </button>
          </form>
          {channelLink && (
            <p className="channel-note">
              <span className="dot" aria-hidden="true" />
              New jobs every morning on our{" "}
              <a className="text-link" href={channelLink} target="_blank" rel="noopener">
                WhatsApp jobs channel
              </a>
            </p>
          )}
        </div>
      </section>

      <div className="container">
        <div className="board">
          <aside className="board-filters" aria-label="Filters">
            <div>
              <p className="f-label">Category</p>
              <div className="cats" role="group" aria-label="Filter by category">
                {categoryButtons}
              </div>
            </div>
            {otherFilters}
            {filtered && (
              <button type="button" className="clear" onClick={() => setFilters(NO_FILTERS)}>
                Clear all filters
              </button>
            )}
            <div className="card side-card">
              <h3>Stay safe</h3>
              <p>Genuine employers never ask for money to apply or to get an interview.</p>
              <div className="scam" aria-label="Example of a scam advert">
                <b>Airport jobs: cleaners, drivers, loaders</b>
                Salary KES 85,000. No experience needed. Pay <span className="fee">KES 1,000 registration</span> to 07••
                ••• •••
                <span className="note">Never pay to apply</span>
              </div>
            </div>
          </aside>

          <section className="board-results" aria-label="Results">
            <div className="cat-strip" role="group" aria-label="Filter by category">
              {categoryButtons}
            </div>
            <details className="more-filters">
              <summary>
                <Icon name="sliders" size={16} />
                More filters
              </summary>
              <div className="panel">{otherFilters}</div>
            </details>

            <div className="results-bar">
              <p aria-live="polite">
                <b className="num">{shown.length}</b> open {shown.length === 1 ? "job" : "jobs"}
                {filters.cat && ` in ${filters.cat}`}
              </p>
              <SortMenu options={SORTS} value={sort} onChange={setSort} />
            </div>

            {shown.length > 0 ? (
              <div className="job-list">
                {shown.map((job, index) => (
                  <Fragment key={job.slug}>
                    {index === 4 && <CvPromo draftTime={draftTime} />}
                    <JobRow {...job} href={`/jobs/${job.slug}`} today={today} />
                  </Fragment>
                ))}
              </div>
            ) : (
              <div className="job-list job-empty">
                <h3>{jobs.length ? "No jobs match your search" : "No open jobs right now"}</h3>
                <p>
                  {jobs.length
                    ? "Try a different keyword or county, or clear the filters to see every open job."
                    : "New vacancies are added every day. Check back soon."}
                </p>
                {jobs.length > 0 && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilters(NO_FILTERS)}>
                    Clear all filters
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function CategoryButton(props: { label: string; count: number; pressed: boolean; onClick: () => void }) {
  return (
    <button type="button" className="cat" aria-pressed={props.pressed} onClick={props.onClick}>
      {props.label} <span>{props.count}</span>
    </button>
  );
}

// After the fourth job: every job someone finds is a chance to get their CV ready for it
function CvPromo({ draftTime }: { draftTime: string }) {
  return (
    <aside className="job-promo">
      <div>
        <h3>Applying to one of these?</h3>
        <p>
          Open the job and choose <b>Let us tailor it</b>. We&apos;ll rewrite your CV for that advert, with a first
          draft within {draftTime}, well before most deadlines.
        </p>
        <StageTrack of={5} at={2} />
      </div>
      <Link className="btn btn-primary" href="/order">
        Tailor my CV
      </Link>
    </aside>
  );
}

// Starts from a shared link such as /jobs?cat=Healthcare. The address is only known in the browser, so the page
// is built with the plain list (inside <Suspense>) and this takes over once it loads.
export function JobsBrowserFromLink(props: Omit<Props, "initial">) {
  const params = useSearchParams();
  const initial = {
    ...NO_FILTERS,
    q: params.get("q") ?? "",
    loc: params.get("loc") ?? "",
    cat: params.get("cat") ?? "",
  };
  return <JobsBrowser {...props} initial={initial} />;
}
