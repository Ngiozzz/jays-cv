"use client";

import { Icon } from "@/components/icons/Icon";
import { PointsField } from "@/components/admin/jobs/PointsEditor";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { deleteJobAction, saveJobAction } from "@/app/(admin)/admin/(signed-in)/jobs/actions";
import { JobCard } from "@/components/jobs/JobCard";
import type { LinkResult } from "@/modules/ai/links";
import { readingReport } from "@/modules/ai/reading-report";
import { addDays, daysUntil, type JobDisplayStatus } from "@/modules/jobs/jobs.rules";
import {
  JOB_CATEGORIES,
  JOB_TYPES,
  MAX_TAGS,
  WORK_MODES,
  previewOf,
  publishProblems,
  type JobInput,
} from "@/modules/jobs/jobs.schema";
import { companyKey } from "@/modules/jobs/companies";
import type { JobPlace } from "@/modules/jobs/counties";
import { AiReport } from "./AiReport";
import { ApplyFields } from "./ApplyFields";
import { CompanyLogoField, type KnownCompany } from "./CompanyLogoField";
import { CountyPicker } from "./CountyPicker";
import { FormField } from "./FormField";
import { JobStatusPill } from "./JobStatusPill";
import { PosterPanel } from "./PosterPanel";
import { PosterSection } from "./PosterSection";

// The input each reading field jumps to from the AI's report
const FIELD_IDS: Record<string, string> = {
  title: "f-title",
  company: "f-company",
  location: "f-county",
  category: "f-category",
  type: "f-type",
  workMode: "f-mode",
  salary: "f-salary",
  summary: "f-summary",
  responsibilities: "f-resp",
  requirements: "f-req",
  tags: "f-tags",
  deadline: "f-deadline",
  apply: "f-apply",
};

// The reading field an input belongs to ("applyEmail" → "apply", "town" → "location")
const PLACE_INPUTS = ["counties", "countiesChanged", "town", "country"];
const fieldOf = (name: string) =>
  name.startsWith("apply") ? "apply" : PLACE_INPUTS.includes(name) ? "location" : name;

type Props = {
  jobId: string | null;
  initial: JobInput;
  status: JobDisplayStatus | "new";
  today: string;
  posterUrl: string | null;
  aiPretend: boolean;
  companies: KnownCompany[];
  // The day an "open until filled" job comes off the website by itself
  autoCloseDay: string;
  // Edit job only: the job's page on the website, and when it was posted ("Posted today")
  publicUrl?: string | null;
  postedText?: string | null;
};

export function JobEditor(props: Props) {
  const { jobId, initial, status, today, posterUrl, aiPretend, companies, autoCloseDay } = props;
  // Post a job and Edit job share one layout: Save stays at the top and the poster is shown large beside
  // the form. Edit job puts the deadline first; Post a job starts on "Start with the poster".
  const editing = jobId !== null;
  // Post a job shows the form once there's a poster, or "Type the job in yourself" was pressed (a job
  // copied from another one starts with the form)
  const [started, setStarted] = useState(editing || Boolean(initial.title));
  // While the AI reads the poster, the form shows grey placeholders
  const [aiReading, setAiReading] = useState(false);
  const [state, save, saving] = useActionState(saveJobAction.bind(null, jobId), null);
  const [values, setValues] = useState(initial);
  const [live, setLive] = useState(initial);
  // Bumped when the AI fills the form, so the fields re-render with its values
  const [fillCount, setFillCount] = useState(0);
  // Fields the AI wasn't sure about and the person hasn't touched yet (null: no reading)
  const [unsure, setUnsure] = useState<string[] | null>(null);
  // The links in the text posted with the poster, and whether each could be read
  const [links, setLinks] = useState<LinkResult[]>([]);
  const fields = useRef<HTMLDivElement>(null);
  const errors = state?.fieldErrors ?? {};
  // The poster shown beside the form (a new one chosen shows straight away)
  const [poster, setPoster] = useState(posterUrl);
  // Something changed since the page opened (shows "Unsaved changes")
  const [dirty, setDirty] = useState(false);

  // Highlight what the AI filled in, until the person edits it (see onInput below)
  useEffect(() => {
    if (!fillCount || !fields.current) return;
    fields.current.querySelectorAll<HTMLInputElement>("input, textarea, select").forEach((el) => {
      const filled = el.type === "checkbox" || el.type === "radio" ? false : Boolean(el.value);
      const doubtful = el.type !== "checkbox" && el.type !== "radio" && Boolean(unsure?.includes(fieldOf(el.name)));
      el.classList.toggle("ai-filled", filled && !doubtful);
      el.classList.toggle("ai-unsure", doubtful);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only after each new reading
  }, [fillCount]);

  const fillFromPoster = (job: JobInput, doubtful: string[], read: LinkResult[]) => {
    setValues(job);
    setLive(job);
    setUnsure(doubtful);
    setLinks(read);
    setFillCount((count) => count + 1);
  };

  // Editing a field the AI wasn't sure about counts as checking it
  const touched = (el: HTMLElement) => {
    el.classList.remove("ai-filled", "ai-unsure");
    const name = (el as HTMLInputElement).name;
    if (name && unsure?.includes(fieldOf(name))) setUnsure(unsure.filter((key) => key !== fieldOf(name)));
  };

  // Live preview and checklist follow what's typed
  const readForm = (form: HTMLFormElement) => {
    if (!dirty) setDirty(true);
    const preview = previewOf(new FormData(form));
    if (preview) setLive(preview);
  };

  // Submitted by hand (not through the form's action) so typed text stays if something needs fixing
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const native = event.nativeEvent as SubmitEvent;
    const data = new FormData(event.currentTarget, native.submitter);
    startTransition(() => save(data));
  };

  const site = (
    <JobCard
      {...live}
      deadline={live.openEnded ? null : live.deadline}
      today={today}
      logoUrl={companies.find((c) => companyKey(c.name) === companyKey(live.company))?.logoUrl}
    />
  );
  const posterSection = (
    <PosterSection
      mode={editing ? "edit" : "new"}
      existingUrl={posterUrl}
      error={errors.poster}
      aiPretend={aiPretend}
      onRead={fillFromPoster}
      onClear={() => setUnsure(null)}
      onPoster={(url) => {
        setPoster(url);
        if (url) setStarted(true);
      }}
      started={started}
      onStart={() => {
        setStarted(true);
        requestAnimationFrame(() => document.getElementById("f-title")?.focus());
      }}
      onReading={setAiReading}
    />
  );
  // What still has to be filled in before publishing, for the bar at the top
  const toDo = sectionStates(live, editing).filter((item) => item.required && !item.ok).length;
  const hasErrors = Object.keys(errors).length > 0;
  const deadline = (
    <DeadlineSection initial={values} live={live} today={today} autoCloseDay={autoCloseDay} error={errors.deadline} />
  );

  const apply = (
    <section className="form-section" id="f-apply">
      <h2>How to apply</h2>
      <p className="hint">Choose how the employer wants applications. Only the fields you need will show.</p>
      <ApplyFields initial={values.apply} method={live.apply.method} errors={errors} />
      <div className="fgrid">
        <FormField
          id="f-source"
          label="Where did you find this advert?"
          full
          hint="Shown on the job page so readers can see the original source."
        >
          <input
            type="text"
            id="f-source"
            name="source"
            defaultValue={values.source}
            placeholder="e.g. Company's LinkedIn page"
          />
        </FormField>
      </div>
    </section>
  );
  const basics = (
    <BasicsSection
      initial={values}
      errors={errors}
      company={live.company}
      companies={companies}
      placeUnsure={Boolean(unsure?.includes("location"))}
    />
  );
  const details = <DetailsSection initial={values} />;

  return (
    <form
      className={started ? "post-layout is-editing" : "post-layout is-editing is-start"}
      noValidate
      onSubmit={submit}
      onInput={(e) => {
        touched(e.target as HTMLElement);
        readForm(e.currentTarget);
      }}
      onChange={(e) => {
        touched(e.target as HTMLElement);
        readForm(e.currentTarget);
      }}
    >
      <div className="editor-bar">
        <h1 className={editing || live.title ? undefined : "is-placeholder"}>
          {live.title || (editing ? "Untitled job" : "Post a job")}
        </h1>
        {started && (
          <div className="editor-bar-acts">
            {hasErrors ? (
              <span className="editor-errors" role="alert">
                Please fix the highlighted fields
              </span>
            ) : editing ? (
              dirty && <span className="editor-unsaved">Unsaved changes</span>
            ) : (
              <span className="editor-todo">
                {toDo ? `${toDo} part${toDo > 1 ? "s" : ""} to fill in before publishing` : "Ready to publish"}
              </span>
            )}
            {editing && dirty && (
              <button type="button" className="btn btn-quiet" onClick={() => window.location.reload()}>
                Discard
              </button>
            )}
            <button
              type="submit"
              name="intent"
              value="draft"
              className={editing ? "btn btn-ghost" : "btn btn-quiet"}
              disabled={saving || aiReading}
            >
              {editing && status !== "draft" ? "Move to drafts" : "Save as draft"}
            </button>
            <button
              type="submit"
              name="intent"
              value="publish"
              className="btn btn-primary"
              disabled={saving || aiReading}
            >
              {saving && <span className="spin" aria-hidden="true" />}
              {saving ? "Saving…" : editing && status === "published" ? "Save changes" : "Publish job"}
            </button>
          </div>
        )}
      </div>
      {editing && (
        <p className="editor-status">
          <JobStatusPill status={status} />
          {props.postedText && <span>{props.postedText}</span>}
          {live.company && <span>{live.company}</span>}
          {props.publicUrl && status !== "draft" && (
            <a href={props.publicUrl} target="_blank" rel="noreferrer">
              View on the website
              <Icon name="link" size={14} />
            </a>
          )}
        </p>
      )}

      <div className="post-form">
        {/* Always in the same place, so a poster being read isn't lost when the form appears */}
        {!editing && posterSection}
        {started && unsure && !aiReading && (
          <AiReport report={readingReport(live, unsure)} links={links} idOf={(key) => FIELD_IDS[key] ?? `f-${key}`} />
        )}
        {started && (
          <div
            ref={fields}
            key={fillCount}
            className={aiReading ? "post-fields is-ai-reading" : "post-fields"}
            aria-busy={aiReading}
          >
            {editing ? (
              <>
                {deadline}
                {basics}
                {details}
                {apply}
              </>
            ) : (
              <>
                {basics}
                {deadline}
                {apply}
                {details}
              </>
            )}
          </div>
        )}
        {editing && posterSection}
        {editing && jobId && <DeleteJob jobId={jobId} title={initial.title} />}
      </div>

      {started && (
        <aside className="post-aside">
          <SectionIndex job={live} editing={editing} />
          <PosterPanel url={poster} site={site} scanning={aiReading} isNew={!editing} />
        </aside>
      )}
    </form>
  );
}

type BasicsProps = {
  initial: JobInput;
  errors: Record<string, string>;
  company: string;
  companies: KnownCompany[];
  placeUnsure: boolean;
};

function BasicsSection({ initial, errors, company, companies, placeUnsure }: BasicsProps) {
  const [place, setPlace] = useState<JobPlace>({
    counties: initial.counties,
    town: initial.town,
    country: initial.country,
  });
  return (
    <section className="form-section" id="f-sec-job">
      <h2>The job</h2>
      <p className="hint">What it is, who&apos;s hiring and where.</p>
      <div className="fgrid">
        <FormField id="f-title" label="Job title" required full error={errors.title}>
          <input type="text" id="f-title" name="title" defaultValue={initial.title} placeholder="e.g. I.T Specialist" />
        </FormField>
        <FormField
          id="f-company"
          label="Company"
          required
          error={errors.company}
          hint='If the advert hides the name, describe it, e.g. "Private hospital, Nairobi".'
        >
          <input
            type="text"
            id="f-company"
            name="company"
            defaultValue={initial.company}
            placeholder="e.g. Kilimall"
            list="known-companies"
            autoComplete="off"
          />
          {/* Suggests companies already used, so their saved logo is picked up */}
          <datalist id="known-companies">
            {companies.map((c) => (
              <option key={c.name} value={c.name} />
            ))}
          </datalist>
        </FormField>
        <CompanyLogoField company={company} known={companies} error={errors.companyLogo} />
        <CountyPicker
          value={place}
          onChange={setPlace}
          idPrefix="f"
          formNames
          unsure={placeUnsure}
          errors={{ location: errors.location, country: errors.country }}
        />
        <FormField id="f-category" label="Category">
          <select id="f-category" name="category" defaultValue={initial.category}>
            <option value="">Choose a category</option>
            {JOB_CATEGORIES.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </FormField>
        <FormField id="f-type" label="Job type">
          <select id="f-type" name="type" defaultValue={initial.type}>
            {JOB_TYPES.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </FormField>
        <FormField id="f-mode" label="Work setting">
          <select id="f-mode" name="workMode" defaultValue={initial.workMode}>
            {WORK_MODES.map((mode) => (
              <option key={mode}>{mode}</option>
            ))}
          </select>
        </FormField>
        <FormField id="f-salary" label="Salary">
          <input
            type="text"
            id="f-salary"
            name="salary"
            defaultValue={initial.salary}
            placeholder="Only if the advert says, e.g. KES 60,000"
          />
        </FormField>
      </div>
    </section>
  );
}

function DetailsSection({ initial }: { initial: JobInput }) {
  return (
    <section className="form-section" id="f-sec-details">
      <h2>Details</h2>
      <p className="hint">
        Written text helps people find the job on Google. One point per row: Enter adds the next, and a pasted list
        splits into points.
      </p>
      <div className="fgrid">
        <FormField id="f-summary" label="About the role" full>
          <textarea
            id="f-summary"
            name="summary"
            rows={3}
            defaultValue={initial.summary}
            placeholder="One or two sentences about the job"
          />
        </FormField>
        <FormField id="f-resp-0" label="Responsibilities" full>
          <PointsField
            id="f-resp"
            name="responsibilities"
            initial={initial.responsibilities}
            addLabel="Add a responsibility"
            placeholder="e.g. Prepare monthly financial reports"
          />
        </FormField>
        <FormField id="f-req-0" label="Requirements" full>
          <PointsField
            id="f-req"
            name="requirements"
            initial={initial.requirements}
            addLabel="Add a requirement"
            placeholder="e.g. Degree in Accounting or Finance"
          />
        </FormField>
        <FormField
          id="f-tags"
          label="Search tags"
          full
          hint={`Separate with commas, up to ${MAX_TAGS}. Each tag gets its own page (e.g. "CPA jobs in Kenya") that people can find on Google.`}
        >
          <input
            type="text"
            id="f-tags"
            name="tags"
            defaultValue={initial.tags.join(", ")}
            placeholder="e.g. CPA, Accounting, Nairobi, Entry level"
          />
        </FormField>
      </div>
    </section>
  );
}

type DeadlineProps = {
  initial: JobInput;
  live: JobInput;
  today: string;
  autoCloseDay: string;
  error?: string;
};

const dateOf = (iso: string) => new Date(`${iso}T00:00:00Z`);
const longDay = (iso: string) =>
  dateOf(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const leftText = (days: number) =>
  days < 0 ? "Already closed" : days === 0 ? "Closes today" : days === 1 ? "1 day left" : `${days} days left`;

// The deadline: the day shown large with the days left, and quick ways to push it back
function DeadlineSection({ initial, live, today, autoCloseDay, error }: DeadlineProps) {
  const input = useRef<HTMLInputElement>(null);
  const openEnded = live.openEnded;
  const day = openEnded ? autoCloseDay : live.deadline;
  const left = day ? daysUntil(day, today) : null;
  const urgent = left !== null && left <= 2;

  // +7 days etc. count from the deadline, or from today if it has already passed
  const push = (days: number) => {
    const el = input.current;
    if (!el) return;
    const from = el.value && el.value > today ? el.value : today;
    el.value = addDays(from, days);
    // Tell the form, so the preview and "Unsaved changes" follow
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };

  return (
    <section className="form-section" id="f-sec-deadline">
      <h2>Deadline</h2>
      <p className="hint">The job comes off the website by itself after this day.</p>
      <div className="deadline-card">
        <div className={`date-tile${openEnded ? " is-open" : urgent ? " is-urgent" : ""}`} aria-hidden="true">
          {openEnded ? (
            <b>Open</b>
          ) : day ? (
            <>
              <small>{dateOf(day).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })}</small>
              <b>{dateOf(day).getUTCDate()}</b>
              <small>
                {dateOf(day).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })}
              </small>
            </>
          ) : (
            <small>No date yet</small>
          )}
        </div>
        <div className="deadline-main">
          <p className={urgent && !openEnded ? "left-line is-urgent" : "left-line"}>
            {left === null ? "Set the closing day" : leftText(left)}
            <small>
              {openEnded && day
                ? `Open until filled: it closes by itself on ${longDay(day)}`
                : day
                  ? `Closes on ${longDay(day)}`
                  : "Pick the day from the advert"}
            </small>
          </p>
          <div className="deadline-quick">
            {[7, 14, 30].map((days) => (
              <button
                key={days}
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => push(days)}
                disabled={openEnded}
              >
                +{days} days
              </button>
            ))}
            <label className="sr-only" htmlFor="f-deadline">
              Application deadline
            </label>
            <input
              ref={input}
              type="date"
              id="f-deadline"
              name="deadline"
              defaultValue={initial.deadline ?? ""}
              disabled={openEnded}
            />
          </div>
          <label className="inline-check">
            <input type="checkbox" name="openEnded" defaultChecked={initial.openEnded} /> Open until filled: no
            deadline, it closes by itself 30 days after posting
          </label>
          {error && (
            <small className="field-error" role="alert">
              {error}
            </small>
          )}
        </div>
      </div>
    </section>
  );
}

// Each part of the form and whether it's done. Details are optional; the rest must be done to publish.
function sectionStates(job: JobInput, editing: boolean) {
  const problems = job.title ? publishProblems(job).map((p) => p.path) : ["title"];
  const missing = (...paths: string[]) => paths.some((path) => problems.some((p) => p.startsWith(path)));
  const details = Boolean(job.summary || job.responsibilities.length || job.requirements.length);
  const deadline = {
    id: "f-sec-deadline",
    label: "Deadline",
    ok: !missing("deadline"),
    note: job.openEnded ? "Open" : "Set",
    required: true,
  };
  const basics = {
    id: "f-sec-job",
    label: "The job",
    ok: !missing("title", "company", "location"),
    note: "Done",
    required: true,
  };
  const about = { id: "f-sec-details", label: "Details", ok: details, note: "Done", required: false };
  const apply = { id: "f-apply", label: "How to apply", ok: !missing("apply"), note: "Done", required: true };
  return editing ? [deadline, basics, about, apply] : [basics, deadline, apply, about];
}

// The sections, each with whether it's done, to jump between them
function SectionIndex({ job, editing }: { job: JobInput; editing: boolean }) {
  const items = sectionStates(job, editing);
  const ids = items.map((item) => item.id).join(" ");
  const [current, setCurrent] = useState(items[0].id);

  // The section on screen is marked as you scroll
  useEffect(() => {
    const list = ids.split(" ");
    const onScroll = () => {
      let on = list[0];
      for (const id of list) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < 200) on = id;
      }
      setCurrent(on);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [ids]);

  return (
    <nav className="panel section-index" aria-label="Sections">
      {items.map((item) => (
        <a key={item.id} href={`#${item.id}`} className={item.id === current ? "is-on" : undefined}>
          <span className={item.ok ? "dot ok" : "dot"} aria-hidden="true" />
          {item.label}
          <span className={item.ok ? "state ok" : "state"}>
            {item.ok ? item.note : item.required ? "To do" : "Optional"}
          </span>
        </a>
      ))}
    </nav>
  );
}

function DeleteJob({ jobId, title }: { jobId: string; title: string }) {
  const confirmDelete = () => {
    if (window.confirm(`Delete "${title}" for good? This can't be undone.`)) {
      startTransition(() => deleteJobAction(jobId, "editor"));
    }
  };
  return (
    <section className="form-section danger-zone">
      <p>
        Deleting removes the job and its page for good. To take it off the website for now, move it to drafts instead.
      </p>
      <button type="button" className="btn btn-danger btn-sm" onClick={confirmDelete}>
        <Icon name="trash" />
        Delete for good
      </button>
    </section>
  );
}
