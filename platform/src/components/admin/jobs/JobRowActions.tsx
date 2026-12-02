"use client";

import Link from "next/link";
import { useActionState } from "react";
import { deleteJobAction, keepOpenAction, setPublishedAction } from "@/app/(admin)/admin/(signed-in)/jobs/actions";
import { Icon } from "@/components/icons/Icon";
import type { JobDisplayStatus } from "@/modules/jobs/jobs.rules";

type Props = { jobId: string; title: string; shownAs: JobDisplayStatus; canKeepOpen?: boolean };

export function JobRowActions({ jobId, title, shownAs, canKeepOpen = false }: Props) {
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
            Keep open
          </button>
        </form>
      )}
      <Link className="icon-btn" href={`/admin/jobs/${jobId}`} title="Edit">
        <Icon name="edit" />
      </Link>
      <form action={toggle}>
        <button type="submit" className="icon-btn" title={publish ? "Publish" : "Move to drafts"} disabled={pending}>
          <Icon name={publish ? "upload" : "eye-off"} />
        </button>
      </form>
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
