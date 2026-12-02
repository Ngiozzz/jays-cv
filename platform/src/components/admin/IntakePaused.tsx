import Link from "next/link";
import { Icon } from "@/components/icons/Icon";

// Shown on Bulk post, Job sources and Jobs found while they are switched off (see modules/jobs/intake.ts)
export function IntakePaused({ what }: { what: string }) {
  return (
    <section className="panel paused-panel">
      <Icon name="clock" />
      <h2>{what} is switched off for now</h2>
      <p>
        Jobs are posted one at a time for now. Upload a poster in Post a job and the AI fills in the form for you.
        Nothing here was deleted: it comes back once it&apos;s been reworked.
      </p>
      <Link className="btn btn-primary" href="/admin/jobs/new">
        <Icon name="plus" size={18} />
        Post a job
      </Link>
    </section>
  );
}
