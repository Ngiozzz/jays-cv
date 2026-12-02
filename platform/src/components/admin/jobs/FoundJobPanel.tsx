"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { HowToApply } from "@/components/jobs/HowToApply";
import { DISCARD_ORDER, DiscardReasons, usePanelKeys } from "@/components/admin/keys/ListKeys";
import { FindProof } from "./FindProof";
import { NEEDS_CONFIRMING } from "@/modules/inbox/inbox.flags";
import type { FoundJob } from "@/modules/job-sources/found.view";
import { deadlineLabel } from "@/modules/jobs/jobs.rules";

export const DISCARD_CHOICES = DISCARD_ORDER.map((choice) => ({ value: choice.key, label: choice.label }));

type Props = {
  job: FoundJob;
  today: string;
  position: { index: number; total: number };
  busy: boolean;
  onStep: (step: 1 | -1) => void;
  onClose: () => void;
  onDecide: (decision: string) => void;
  // Opened with D on the list: the reasons show straight away
  startDiscard?: boolean;
};

// One found job in full, as it would be published, with publish / discard right there
export function FoundJobPanel({ job, today, position, busy, onStep, onClose, onDecide, startDiscard = false }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [discarding, setDiscarding] = useState(startDiscard && job.status === "check");
  const [showPdf, setShowPdf] = useState(false);
  const details = job.job;
  const waiting = job.status === "check";

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  // ← → move through the list, D discard, Shift+P publish (Esc closes: the dialog does that)
  usePanelKeys({
    enabled: !busy,
    onStep,
    onDiscard: () => waiting && setDiscarding(true),
    onPublish: () => waiting && details && publish(),
  });

  function publish() {
    const risky = job.flags.filter((flag) => NEEDS_CONFIRMING.includes(flag.key));
    if (risky.length && !window.confirm(`${risky.map((flag) => flag.more).join(" ")} Publish anyway?`)) return;
    onDecide("publish");
  }

  const warnings = job.flags.filter((flag) => flag.level !== "info");
  const notes = job.flags.filter((flag) => flag.level === "info");
  const deadlineLine = details?.openEnded
    ? "Open until filled"
    : details?.deadline
      ? deadlineLabel(details.deadline, today).text
      : "No deadline given";

  return (
    <dialog ref={dialog} className="admin-dialog found-panel" onClose={onClose} aria-labelledby="found-panel-title">
      <div className="found-panel-head">
        <div>
          <p className="found-panel-from">
            From {job.source}
            {job.pageUrl && (
              <>
                {" · "}
                <a href={job.pageUrl} target="_blank" rel="noopener noreferrer">
                  Original advert ↗
                </a>
              </>
            )}
          </p>
          <h2 id="found-panel-title">{job.title}</h2>
          {job.company && <p className="found-panel-company">{job.company}</p>}
        </div>
        <div className="found-panel-nav">
          <button
            type="button"
            className="icon-btn"
            onClick={() => onStep(-1)}
            disabled={position.index <= 0}
            title="Previous (←)"
          >
            ‹
          </button>
          <span>
            {position.index + 1} of {position.total}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onStep(1)}
            disabled={position.index >= position.total - 1}
            title="Next (→)"
          >
            ›
          </button>
          <button type="button" className="icon-btn" onClick={() => dialog.current?.close()} title="Close">
            <Icon name="x" />
          </button>
        </div>
      </div>

      <div className="found-panel-body">
        {job.proof && (
          <FindProof
            apply={job.proof.apply}
            deadline={job.proof.deadline}
            posted={job.proof.posted}
            pageUrl={job.pageUrl}
          />
        )}
        {(warnings.length > 0 || job.aiCheckReason || job.readError) && (
          <div className="found-panel-flags">
            {job.readError && <p className="found-flag critical">{job.readError}</p>}
            {warnings.map((flag) => (
              <p key={flag.key + flag.text} className={`found-flag ${flag.level}`}>
                <strong>{flag.text}:</strong> {flag.more}
              </p>
            ))}
            {job.aiCheckReason && (
              <p className={job.aiCheck === "job" ? "found-flag ok" : "found-flag info"}>
                <strong>AI check:</strong> {job.aiCheckReason}
              </p>
            )}
          </div>
        )}

        {details ? (
          <>
            <dl className="found-facts">
              <div>
                <dt>Location</dt>
                <dd>{details.location || "Not specified"}</dd>
              </div>
              <div>
                <dt>Job type</dt>
                <dd>
                  {details.type} · {details.workMode}
                </dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{details.category || "Not set"}</dd>
              </div>
              <div>
                <dt>Deadline</dt>
                <dd>{deadlineLine}</dd>
              </div>
              {details.salary && (
                <div>
                  <dt>Salary</dt>
                  <dd>{details.salary}</dd>
                </div>
              )}
            </dl>
            {notes.map((flag) => (
              <p key={flag.key + flag.text} className="found-flag info">
                {flag.more}
              </p>
            ))}

            {details.summary && (
              <section>
                <h3>About the role</h3>
                <p>{details.summary}</p>
              </section>
            )}
            {details.responsibilities.length > 0 && (
              <section>
                <h3>Responsibilities</h3>
                <ul>
                  {details.responsibilities.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </section>
            )}
            {details.requirements.length > 0 && (
              <section>
                <h3>Requirements</h3>
                <ul>
                  {details.requirements.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </section>
            )}
            <HowToApply apply={details.apply} jobTitle={details.title} deadlineLine={deadlineLine} />
            {details.tags.length > 0 && <p className="found-tags">Search tags: {details.tags.join(" · ")}</p>}
          </>
        ) : (
          <p className="hint-sm">This job hasn&apos;t been read yet, so there are no details to show.</p>
        )}

        {job.pdfUrl && (
          <section>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPdf(!showPdf)}>
              {showPdf ? "Hide the PDF advert" : "Show the PDF advert"}
            </button>
            {showPdf && <iframe className="d-pdf" src={`${job.pdfUrl}#view=FitH`} title="The PDF advert" />}
          </section>
        )}
      </div>

      <div className="found-panel-actions">
        {waiting ? (
          <>
            {discarding ? (
              <DiscardReasons
                suggested={job.flags.find((flag) => DISCARD_ORDER.some((choice) => choice.key === flag.key))?.key}
                busy={busy}
                onCancel={() => setDiscarding(false)}
                onDiscard={onDecide}
              />
            ) : (
              <button type="button" className="btn btn-ghost" onClick={() => setDiscarding(true)} disabled={busy}>
                <Icon name="trash" size={16} />
                Discard <kbd>D</kbd>
              </button>
            )}
            <Link className="btn btn-ghost" href={`/admin/inbox?item=${job.id}`}>
              <Icon name="edit" size={16} />
              Edit in Bulk post
            </Link>
            <button type="button" className="btn btn-primary" onClick={publish} disabled={busy || !details}>
              <Icon name="upload" size={16} />
              {busy ? "Working…" : "Publish"} <kbd>Shift+P</kbd>
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={() => dialog.current?.close()}>
            Close
          </button>
        )}
      </div>
    </dialog>
  );
}
