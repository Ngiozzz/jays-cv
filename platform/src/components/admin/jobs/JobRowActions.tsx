"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { deleteJobAction, keepOpenAction, setPublishedAction } from "@/app/(admin)/admin/(signed-in)/jobs/actions";
import { Icon } from "@/components/icons/Icon";
import type { JobDisplayStatus } from "@/modules/jobs/jobs.rules";

type Props = {
  jobId: string;
  slug: string;
  title: string;
  shownAs: JobDisplayStatus;
  canKeepOpen?: boolean;
  openEnded?: boolean;
};

// A job row's actions: the one you need most as a button, the rest (Delete last) in the ⋯ menu
export function JobRowActions({ jobId, slug, title, shownAs, canKeepOpen = false, openEnded = false }: Props) {
  const closed = shownAs === "expired";
  const draft = shownAs === "draft";
  const [state, toggle, pending] = useActionState(setPublishedAction.bind(null, jobId, draft), null);
  const [kept, keep, keeping] = useActionState(keepOpenAction.bind(null, jobId), null);
  const error = state?.error ?? kept?.error;
  const menu = useRef<HTMLDetailsElement>(null);

  // The menu closes on a click anywhere else, or Escape
  useEffect(() => {
    const close = (event: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !el.contains(event.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  const confirmDelete = (event: React.FormEvent) => {
    if (!window.confirm(`Delete "${title}" for good? This can't be undone.`)) event.preventDefault();
  };

  return (
    <div className="cell-actions">
      {closed ? (
        openEnded ? (
          <form action={keep}>
            <button type="submit" className="btn btn-ghost btn-sm" disabled={keeping}>
              Re-open 30 days
            </button>
          </form>
        ) : (
          // A job with the employer's deadline re-opens with a new deadline, set in the editor
          <Link className="btn btn-ghost btn-sm" href={`/admin/jobs/${jobId}?reopen=1`}>
            Re-open
          </Link>
        )
      ) : (
        <Link className="btn btn-ghost btn-sm" href={`/admin/jobs/${jobId}`}>
          Edit
        </Link>
      )}

      <details className="row-menu" ref={menu}>
        <summary className="icon-btn" aria-label={`More for ${title}`}>
          <Icon name="more" />
        </summary>
        <div className="row-menu-list" role="menu">
          {!draft && (
            <a role="menuitem" href={`/jobs/${slug}`} target="_blank" rel="noreferrer">
              <Icon name="eye" />
              {closed ? "See its page" : "View on the website"}
            </a>
          )}
          {canKeepOpen && !closed && (
            <form action={keep}>
              <button type="submit" role="menuitem" disabled={keeping}>
                <Icon name="clock" />
                Keep open 30 more days
              </button>
            </form>
          )}
          <Link role="menuitem" href={`/admin/jobs/new?copy=${jobId}`}>
            <Icon name="copy" />
            Copy as a new job
          </Link>
          {!closed && (
            <form action={toggle}>
              <button type="submit" role="menuitem" disabled={pending}>
                <Icon name={draft ? "upload" : "eye-off"} />
                {draft ? "Publish" : "Take off the website"}
              </button>
            </form>
          )}
          <hr />
          <form action={deleteJobAction.bind(null, jobId, "list")} onSubmit={confirmDelete}>
            <button type="submit" role="menuitem" className="danger">
              <Icon name="trash" />
              Delete for good
            </button>
          </form>
        </div>
      </details>
      {error && (
        <p className="field-error row-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
