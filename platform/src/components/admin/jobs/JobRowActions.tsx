"use client";

import Link from "next/link";
import { useActionState } from "react";
import { deleteJobAction, keepOpenAction, setPublishedAction } from "@/app/(admin)/admin/(signed-in)/jobs/actions";
import { Icon } from "@/components/icons/Icon";
import type { JobDisplayStatus } from "@/modules/jobs/jobs.rules";

type Props = {
  jobId: string;
  title: string;
  shownAs: JobDisplayStatus;
  canKeepOpen?: boolean;
  openEnded?: boolean;
};

export function JobRowActions({ jobId, title, shownAs, canKeepOpen = false, openEnded = false }: Props) {
  const closed = shownAs === "expired";
  const publish = shownAs === "draft";
  const [state, toggle, pending] = useActionState(setPublishedAction.bind(null, jobId, publish), null);
  const [kept, keep, keeping] = useActionState(keepOpenAction.bind(null, jobId), null);
  const error = state?.error ?? kept?.error;

  const confirmDelete = (event: React.FormEvent) => {
    if (!window.confirm(`Delete "${title}"? This can't be undone.`)) event.preventDefault();
  };

  return (
    <div className="cell-actions">
      {canKeepOpen && (
        <form action={keep}>
          <button
            type="submit"
            className="btn btn-ghost btn-sm"
            title="Keep it on the website 30 more days"
            disabled={keeping}
          >
            {closed ? "Re-open 30 days" : "Keep open"}
          </button>
        </form>
      )}
      {/* A job with the employer's deadline re-opens with a new deadline, set in the editor */}
      {closed && !openEnded && (
        <Link className="btn btn-ghost btn-sm" href={`/admin/jobs/${jobId}?reopen=1`} title="Give it a new deadline">
          Re-open
        </Link>
      )}
      {closed && (
        <Link className="icon-btn" href={`/admin/jobs/new?copy=${jobId}`} title="Copy as a new job">
          <Icon name="copy" />
        </Link>
      )}
      <Link className="icon-btn" href={`/admin/jobs/${jobId}`} title="Edit">
        <Icon name="edit" />
      </Link>
      {!closed && (
        <form action={toggle}>
          <button type="submit" className="icon-btn" title={publish ? "Publish" : "Move to drafts"} disabled={pending}>
            <Icon name={publish ? "upload" : "eye-off"} />
          </button>
        </form>
      )}
      <form action={deleteJobAction.bind(null, jobId, "list")} onSubmit={confirmDelete}>
        <button type="submit" className="icon-btn danger" title="Delete">
          <Icon name="trash" />
        </button>
      </form>
      {error && (
        <p className="field-error row-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
