"use client";

import { AskForTokens } from "@/components/admin/AskForTokens";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { addReadJobsAction } from "@/app/(admin)/admin/(signed-in)/inbox/actions";
import { readPosterAction } from "@/app/(admin)/admin/(signed-in)/jobs/actions";
import { AiProgress, estimate } from "@/components/ai/AiProgress";
import { Icon } from "@/components/icons/Icon";
import { findLinks, type LinkResult } from "@/modules/ai/links";
import type { JobInput } from "@/modules/jobs/jobs.schema";
import type { ReadPosterResult } from "@/modules/jobs/poster.service";
import { shrinkImage } from "./shrink-image";

type Props = {
  // "new": Post a job. Starts on a large "Start with the poster" screen; a poster dropped there is read
  // straight away, and the AI's work shows in a card above the form.
  // "edit": Edit job. A section at the end of the form; the poster shows large beside the form.
  mode: "new" | "edit";
  existingUrl: string | null;
  error?: string;
  aiPretend: boolean;
  onRead: (job: JobInput, unsure: string[], links: LinkResult[]) => void;
  // A new poster was chosen or this one removed: the last reading no longer applies
  onClear: () => void;
  // The poster it holds (a new one chosen, or none after Remove), shown large beside the form
  onPoster: (url: string | null) => void;
  // Post a job: whether the form is showing yet ("Type the job in yourself" shows it without a poster)
  started?: boolean;
  onStart?: () => void;
  // While the AI reads, the form shows grey placeholders
  onReading?: (reading: boolean) => void;
};

type Reading = Extract<ReadPosterResult, { ok: true }>;

const stepsFor = (links: number) => [
  "Sending the poster",
  ...(links ? [`Opening the company's page${links > 1 ? "s" : ""}`] : []),
  "Reading the text",
  "Filling in the job",
  "Checking for scam signs",
];

// The poster: uploaded with the job, and read by the AI to fill in the form, with the text that was
// posted with it (whose links are opened too)
export function PosterSection(props: Props) {
  const { mode, existingUrl, error, aiPretend, onRead, onClear, onPoster } = props;
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(existingUrl);
  const [removed, setRemoved] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [caption, setCaption] = useState("");
  const [reading, startReading] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  // The scam check's warning after a reading (the fixed rules and the AI's opinion)
  const [scam, setScam] = useState<{ level: string; text: string; more: string } | null>(null);
  // The last reading, and which of its jobs is in the form (a poster can list several)
  const [result, setResult] = useState<Reading | null>(null);
  const [chosen, setChosen] = useState(0);
  const [sent, setSent] = useState<"no" | "sending" | "done">("no");
  const [sendError, setSendError] = useState<string | null>(null);
  const links = findLinks(caption).length;

  const { onReading } = props;
  useEffect(() => {
    onReading?.(reading);
  }, [reading, onReading]);

  const forget = () => {
    setMessage(null);
    setScam(null);
    setResult(null);
    setSent("no");
    setSendError(null);
    onClear();
  };

  const read = () => {
    const file = input.current?.files?.[0];
    if (!file) {
      setMessage({ tone: "error", text: "Choose the poster again to read it (saved posters can't be re-read yet)." });
      return;
    }
    const data = new FormData();
    data.set("poster", file);
    data.set("caption", caption);
    startReading(async () => {
      const outcome = await readPosterAction(data);
      if (!outcome.ok) {
        setMessage({ tone: "error", text: outcome.error });
        return;
      }
      setResult(outcome);
      setChosen(0);
      setSent("no");
      setSendError(null);
      onRead(outcome.jobs[0].job, outcome.jobs[0].unsure, outcome.links);
      setScam(outcome.scam);
      setMessage(
        outcome.pretend
          ? {
              tone: "ok",
              text: "Pretend mode: filled in a sample advert. Real reading starts once the Claude API key is added.",
            }
          : mode === "edit"
            ? {
                tone: "ok",
                text:
                  outcome.jobs.length > 1
                    ? `This poster lists ${outcome.jobs.length} jobs. Each one becomes its own job: see below.`
                    : "Details filled in. The list above the form shows what was found, what's missing and what to check.",
              }
            : null,
      );
    });
  };

  // Shrink the chosen image and put the smaller copy back into the form's file field. On Post a job,
  // the AI reads it straight away.
  const takeFile = async (file: File | undefined) => {
    if (!file || !input.current) return;
    if (!file.type.startsWith("image/")) {
      setMessage({ tone: "error", text: "Please choose an image (JPG, PNG or WebP)." });
      return;
    }
    const small = await shrinkImage(file);
    const transfer = new DataTransfer();
    transfer.items.add(small);
    input.current.files = transfer.files;
    const url = URL.createObjectURL(small);
    setPreview(url);
    onPoster(url);
    setRemoved(false);
    forget();
    if (mode === "new") read();
  };

  // A file chosen in the moment before the page became interactive would otherwise be ignored
  useEffect(() => {
    const early = input.current?.files?.[0];
    if (early) void takeFile(early);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page becomes interactive
  }, []);

  // Ctrl+V on Post a job adds a copied poster (e.g. "Copy image" in WhatsApp Web), unless typing in a box
  const latest = useRef(takeFile);
  useEffect(() => {
    latest.current = takeFile;
  });
  useEffect(() => {
    if (mode !== "new") return;
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!file) return;
      event.preventDefault();
      void latest.current(file);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [mode]);

  const remove = () => {
    if (input.current) input.current.value = "";
    setPreview(null);
    onPoster(null);
    setRemoved(Boolean(existingUrl));
    forget();
  };

  const fillWith = (index: number) => {
    if (!result) return;
    setChosen(index);
    onRead(result.jobs[index].job, result.jobs[index].unsure, result.links);
  };

  // The jobs not in the form wait in Bulk post, already read (no second reading)
  const sendOthers = async () => {
    const file = input.current?.files?.[0];
    if (!result || !file) return;
    setSent("sending");
    setSendError(null);
    const data = new FormData();
    data.set("poster", file);
    data.set(
      "payload",
      JSON.stringify({
        caption,
        links: result.links,
        advert: result.advert,
        jobs: result.jobs.filter((_, index) => index !== chosen),
      }),
    );
    const outcome = await addReadJobsAction(data);
    if (outcome.ok) setSent("done");
    else {
      setSent("no");
      setSendError(outcome.error);
    }
  };

  const dropProps = {
    htmlFor: "f-poster-file",
    onDragOver: (event: DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (event: DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      setDragging(false);
      void takeFile(event.dataTransfer.files[0]);
    },
  };

  const others = result ? result.jobs.length - 1 : 0;
  // The file field stays the same element whatever is shown, so a chosen poster is never lost
  const fileInput = (
    <input
      ref={input}
      id="f-poster-file"
      className="sr-only"
      type="file"
      name="poster"
      accept="image/jpeg,image/png,image/webp"
      aria-label="Upload job poster"
      tabIndex={-1}
      onChange={(event: ChangeEvent<HTMLInputElement>) => void takeFile(event.target.files?.[0])}
    />
  );
  const problems = (
    <>
      <AskForTokens message={message?.tone === "error" ? message.text : error} />
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </>
  );

  const several = result && others > 0 && (
    <div className="poster-jobs">
      <p>
        <b>This poster lists {result.jobs.length} jobs.</b> The form has the one you pick
      </p>
      <div className="poster-jobs-picks">
        {result.jobs.map((job, index) => (
          <button
            key={index}
            type="button"
            className={index === chosen ? "poster-job is-sel" : "poster-job"}
            aria-pressed={index === chosen}
            onClick={() => fillWith(index)}
            disabled={sent !== "no"}
          >
            {index + 1}. {job.job.title}
          </button>
        ))}
      </div>
      {sent === "done" ? (
        <p className="poster-jobs-done">
          <Icon name="check" size={16} />
          The other {others} {others > 1 ? "are" : "is"} waiting in <Link href="/admin/inbox">Bulk post</Link>, already
          read. Publish this one here.
        </p>
      ) : (
        <p className="poster-jobs-row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={sendOthers} disabled={sent !== "no"}>
            {sent === "sending" && <span className="spin" aria-hidden="true" />}
            {sent === "sending" ? "Adding…" : `Put the other ${others} in Bulk post`}
          </button>
          <span>They&apos;ll be waiting there, already read</span>
        </p>
      )}
      {sendError && (
        <p className="field-error" role="alert">
          {sendError}
        </p>
      )}
    </div>
  );

  const scamNote = scam && (
    <div className={scam.level === "critical" ? "ai-result error" : "ai-result"} role="alert">
      <span>
        <strong>{scam.text}.</strong> {scam.more}
      </span>
    </div>
  );

  const captionBox = (
    <label className="caption-field">
      <span>
        Text that came with the poster <small className="optional">(optional)</small>
      </span>
      <textarea
        rows={3}
        value={caption}
        maxLength={5000}
        onChange={(event) => setCaption(event.target.value)}
        placeholder="Paste the WhatsApp or LinkedIn caption, with its links. The AI reads it and the company pages the links open."
      />
      {links > 0 && (
        <small>
          {links} link{links > 1 ? "s" : ""} found: the AI will open {links > 1 ? "them" : "it"} too.
        </small>
      )}
    </label>
  );

  // ---------------- Post a job ----------------
  if (mode === "new") {
    // 1. Nothing yet: one clear way in
    if (!props.started && !preview) {
      return (
        <section className="post-start" id="f-poster">
          {fileInput}
          <div className="panel post-start-main">
            <h2>Start with the poster</h2>
            <p>The AI reads it and fills in the job for you. You check it against the poster, then publish</p>
            <label className={dragging ? "post-drop is-over" : "post-drop"} {...dropProps}>
              <span className="post-drop-ic" aria-hidden="true">
                <Icon name="upload" />
              </span>
              <strong>Drop the poster here, or click to choose</strong>
              <small>
                A screenshot or photo from WhatsApp, LinkedIn or Facebook. You can also copy it and press{" "}
                <kbd>Ctrl</kbd>+<kbd>V</kbd>
              </small>
              <span className="btn btn-primary">Choose the poster</span>
            </label>
            <div className="post-or">or</div>
            <div className="post-type-it">
              <button type="button" className="btn btn-quiet" onClick={props.onStart}>
                Type the job in yourself
              </button>
            </div>
            {problems}
          </div>
          <aside className="panel post-how">
            <h3>How it works</h3>
            <ol>
              <li>
                <span className="n">1</span>
                <span>
                  <b>Add the poster</b>The AI reads it as soon as you drop it
                </span>
              </li>
              <li>
                <span className="n">2</span>
                <span>
                  <b>The AI fills in the job</b>Title, company, county, deadline, how to apply and the details. About 10
                  seconds
                </span>
              </li>
              <li>
                <span className="n">3</span>
                <span>
                  <b>Check and publish</b>Anything it wasn&apos;t sure of is marked. A poster with several jobs lets you
                  send the rest to Bulk post
                </span>
              </li>
            </ol>
            {aiPretend && <p className="post-how-note">The AI is in pretend mode until the Claude key is added</p>}
          </aside>
        </section>
      );
    }

    // 2. The AI's work, in a card above the form
    let body: ReactNode;
    if (reading) {
      body = <ReadingSteps steps={stepsFor(links)} seconds={10 + 4 * links} />;
    } else if (!preview) {
      body = (
        <div className="ai-card-head">
          <Icon name="sparkle" />
          <h3>Have the poster after all?</h3>
          <label className="btn btn-ghost btn-sm ai-card-act" {...dropProps}>
            Add the poster
          </label>
          <span className="ai-card-sub">The AI fills in the job from it</span>
        </div>
      );
    } else {
      body = (
        <>
          <div className="ai-card-head">
            {result ? <Icon name="check" className="ai-card-ok" /> : <Icon name="sparkle" />}
            <h3>{result ? "The AI filled in the job from the poster" : "Read the poster with the AI"}</h3>
          </div>
          {message && (
            <div className={message.tone === "ok" ? "ai-result" : "ai-result error"} role="status">
              <span>{message.text}</span>
            </div>
          )}
          {scamNote}
          {several}
          {result ? (
            <details className="ai-card-caption">
              <summary>
                Text that came with the poster{links ? ` (${links} link${links > 1 ? "s" : ""})` : ""} · Read again
              </summary>
              {captionBox}
              <div className="ai-card-row">
                <button type="button" className="btn btn-ghost btn-sm" onClick={read}>
                  <Icon name="sparkle" />
                  Read again
                </button>
                <button type="button" className="link-btn" onClick={remove}>
                  Remove the poster
                </button>
              </div>
            </details>
          ) : (
            <>
              {captionBox}
              <div className="ai-card-row">
                <button type="button" className="btn btn-primary btn-sm" onClick={read}>
                  <Icon name="sparkle" />
                  Read the poster and fill in the job
                </button>
                <button type="button" className="link-btn" onClick={remove}>
                  Remove the poster
                </button>
              </div>
            </>
          )}
        </>
      );
    }
    return (
      <section className={reading ? "panel ai-card is-reading" : "panel ai-card"} id="f-poster" aria-live="polite">
        {fileInput}
        {removed && <input type="hidden" name="removePoster" value="on" />}
        {body}
        {problems}
      </section>
    );
  }

  // ---------------- Edit job ----------------
  return (
    <section className="form-section" id="f-poster">
      {fileInput}
      <h2>The poster</h2>
      <p className="hint">
        Shown beside the form. To read it with AI, add the text that came with it if you have it, then read.
      </p>

      <label className={dragging ? "dropzone drag" : "dropzone"} hidden={Boolean(preview)} {...dropProps}>
        <Icon name="image" />
        <strong>Drop the poster here, or click to choose</strong>
        <small>JPG or PNG, e.g. a screenshot from WhatsApp or Facebook</small>
      </label>
      {removed && <input type="hidden" name="removePoster" value="on" />}

      {preview && (
        <div className="poster-loaded no-thumb">
          <div className="poster-actions">
            {captionBox}
            <button type="button" className="btn btn-ai" onClick={read} disabled={reading}>
              {reading ? <span className="spin" aria-hidden="true" /> : <Icon name="sparkle" />}
              {reading ? "Reading the poster…" : result ? "Read again" : "Read poster & fill in details"}
            </button>
            <AiProgress active={reading} seconds={10 + 4 * links} steps={stepsFor(links)} />
            <p>
              Fills in the title, company, location, deadline and how to apply. Always check the details before
              publishing.{aiPretend ? " (AI is in pretend mode until the Claude API key is added.)" : ""}
            </p>
            {message && (
              <div className={message.tone === "ok" ? "ai-result" : "ai-result error"} role="status">
                <span>{message.text}</span>
              </div>
            )}
            {several}
            {scamNote}
            <button type="button" className="btn btn-danger btn-sm" onClick={remove}>
              <Icon name="trash" />
              Remove poster
            </button>
          </div>
        </div>
      )}
      {problems}
    </section>
  );
}

// What the AI is doing, step by step. It doesn't report its progress, so the step shown is an
// estimate from the usual time, and the bar only reaches the end when the answer arrives.
function ReadingSteps({ steps, seconds }: { steps: string[]; seconds: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const tick = setInterval(() => setElapsed((Date.now() - start) / 1000), 250);
    return () => clearInterval(tick);
  }, []);
  const percent = estimate(elapsed, seconds);
  const at = Math.min(steps.length - 1, Math.floor((percent / 95) * steps.length));
  const slow = elapsed > seconds * 1.5;
  return (
    <>
      <div className="ai-card-head">
        <span className="spin" aria-hidden="true" />
        <h3>The AI is reading the poster</h3>
        <span className="ai-card-time num">
          {slow
            ? "Taking a little longer than usual"
            : `About ${Math.max(1, Math.round(seconds - elapsed))} seconds left`}
        </span>
      </div>
      <div
        className="ai-card-bar"
        role="progressbar"
        aria-label="AI progress (estimated)"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <ol className="ai-steps">
        {steps.map((step, i) => (
          <li key={step} className={i < at ? "is-done" : i === at ? "is-now" : undefined}>
            <span className="ai-step-dot" aria-hidden="true">
              {i < at ? <Icon name="check" size={12} /> : i === at ? <span className="spin" /> : null}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </>
  );
}
