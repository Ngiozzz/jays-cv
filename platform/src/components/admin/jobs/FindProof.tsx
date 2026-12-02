import { formatDay } from "@/modules/jobs/jobs.rules";

type Props = {
  apply: string | null;
  deadline: string | null;
  posted: string | null;
  pageUrl: string | null;
  compact?: boolean;
};

// The proof that a found job is real and open: the lines the AI check copied word for word from the
// advert (and that were found in it), with a link to the original. Checking a job takes seconds.
export function FindProof({ apply, deadline, posted, pageUrl, compact = false }: Props) {
  if (!apply) return null;
  if (compact)
    return (
      <small className="find-proof-line" title={apply}>
        ✓ Apply: “{apply}”
      </small>
    );
  return (
    <div className="find-proof">
      <p className="find-proof-head">
        <strong>From the advert</strong>
        {pageUrl && (
          <a href={pageUrl} target="_blank" rel="noopener noreferrer">
            Open the original ↗
          </a>
        )}
      </p>
      <dl>
        <div>
          <dt>How to apply</dt>
          <dd>“{apply}”</dd>
        </div>
        {deadline && (
          <div>
            <dt>Deadline</dt>
            <dd>“{deadline}”</dd>
          </div>
        )}
        {posted && (
          <div>
            <dt>Posted</dt>
            <dd>{formatDay(posted)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
