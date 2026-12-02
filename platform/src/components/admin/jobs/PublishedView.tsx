import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { Icon } from "@/components/icons/Icon";
import { WhatsAppBubble } from "./WhatsAppBubble";

type Props = {
  jobId: string;
  title: string;
  company: string;
  // "Closes on Sunday 6 Dec · 4 days left" or "Open until filled"
  closes: string;
  publicUrl: string;
  posterUrl: string | null;
  channelPost: string;
};

// Right after a job first goes live: the post for the Job Vacancies channel, ready to copy, and where to
// go next. The editor is one click away (Edit this job).
export function PublishedView({ jobId, title, company, closes, publicUrl, posterUrl, channelPost }: Props) {
  return (
    <div className="published-view">
      <header className="published-head">
        <span className="published-check" aria-hidden="true">
          <Icon name="check" size={20} />
        </span>
        <div>
          <p className="published-kicker">Live on the website now</p>
          <h1>{title}</h1>
          <p className="published-sub">
            {company} · {closes}
          </p>
        </div>
      </header>

      <div className="published-grid">
        <section className="panel published-post">
          <div className="published-post-head">
            <div>
              <h2>Post it to the Job Vacancies channel</h2>
              <p>Copy the message, open the channel on WhatsApp, paste it and send.</p>
            </div>
            <CopyButton text={channelPost} label="Copy for WhatsApp" className="btn btn-primary" />
          </div>
          <WhatsAppBubble text={channelPost} />
        </section>

        <aside className="published-side">
          {posterUrl && (
            <div className="panel published-poster">
              <img src={posterUrl} alt="The job poster" />
            </div>
          )}
          <nav className="panel published-next" aria-label="What next">
            <a href={publicUrl} target="_blank" rel="noreferrer">
              <Icon name="globe" size={16} />
              See it on the website
            </a>
            <Link href={`/admin/jobs/${jobId}`}>
              <Icon name="edit" size={16} />
              Edit this job
            </Link>
            <Link href="/admin/jobs/new">
              <Icon name="plus" size={16} />
              Post another job
            </Link>
            <Link href="/admin/inbox">
              <Icon name="inbox" size={16} />
              Bulk post
            </Link>
            <Link href="/admin/jobs">
              <Icon name="list" size={16} />
              Back to the Job board
            </Link>
          </nav>
        </aside>
      </div>
    </div>
  );
}
