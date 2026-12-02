import Link from "next/link";
import { Icon } from "@/components/icons/Icon";

// Shown on Job sources and Jobs found while the job scraper is switched off (see modules/jobs/intake.ts)
export function IntakePaused({ what }: { what: string }) {
  return (
    <section className="panel paused-panel">
      <Icon name="clock" />
      <h2>{what} is switched off for now</h2>
      <p>
        The job scraper isn&apos;t looking for jobs for now. Post the jobs you find yourself: one at a time in Post a
        job, or several posters at once in Bulk post. Nothing here was deleted: it comes back once it&apos;s been
        reworked.
      </p>
      <div className="paused-acts">
        <Link className="btn btn-primary" href="/admin/jobs/new">
          <Icon name="plus" size={18} />
          Post a job
        </Link>
        <Link className="btn btn-ghost" href="/admin/inbox">
          <Icon name="inbox" size={18} />
          Bulk post
        </Link>
      </div>
    </section>
  );
}
