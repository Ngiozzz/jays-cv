"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { estimate } from "@/components/ai/AiProgress";
import { findLinks } from "@/modules/ai/links";
import type { InboxCard } from "@/modules/inbox/inbox.view";

type Props = {
  cards: InboxCard[];
  // Only the owner sees what reading costs
  tokensPerPoster: number | null;
  onOpen: (id: string) => void;
};

// The usual time to read one advert: longer when its caption has links the AI opens too
const secondsFor = (card: InboxCard) => 10 + 4 * findLinks(card.caption).length;
const stepsFor = (card: InboxCard) => [
  "Waiting its turn",
  card.posterUrl ? "Reading the poster" : "Reading the advert",
  ...(findLinks(card.caption).length ? ["Opening the company's page"] : []),
  "Checking for scam signs",
  "Filling in the job",
];

// "The AI is reading 3 posters": one card per poster, with what it's doing right now. Each card
// leaves when its poster has been read, and its jobs join the list below.
export function ReadingPanel({ cards, tokensPerPoster, onOpen }: Props) {
  if (!cards.length) return null;
  const many = cards.length > 1;
  return (
    <section className="panel ai-reading" aria-live="polite">
      <div className="ai-reading-head">
        <span className="spin" aria-hidden="true" />
        <h2>
          The AI is reading {cards.length} {cards.some((card) => card.posterUrl) ? "poster" : "advert"}
          {many ? "s" : ""}
        </h2>
        <small>Each joins the list below when it&apos;s done. You can keep checking jobs meanwhile</small>
        {tokensPerPoster !== null && (
          <span className="ai-reading-cost num">
            About {(cards.length * tokensPerPoster).toLocaleString("en-KE")} AI tokens
          </span>
        )}
      </div>
      <div className="r-cards">
        {cards.map((card) => (
          <ReadingCard key={card.id} card={card} onOpen={() => onOpen(card.id)} />
        ))}
      </div>
    </section>
  );
}

// The AI doesn't report its progress: the step shown is an estimate from the usual time
function ReadingCard({ card, onOpen }: { card: InboxCard; onOpen: () => void }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const tick = setInterval(() => setElapsed((Date.now() - start) / 1000), 250);
    return () => clearInterval(tick);
  }, []);
  const seconds = secondsFor(card);
  const steps = stepsFor(card);
  const at = Math.min(steps.length - 1, Math.floor((estimate(elapsed, seconds) / 95) * steps.length));
  const slow = elapsed > seconds * 1.5;
  return (
    <button type="button" className="r-card" onClick={onOpen} title="Open this advert">
      <span className="r-thumb scan">
        {card.posterUrl ? <img src={card.posterUrl} alt="" /> : <span>{card.pdfUrl ? "PDF" : "Web"}</span>}
      </span>
      <span className="r-body">
        <span className="r-name">{card.posterName}</span>
        <span className="r-stage">
          <span className="spin" aria-hidden="true" />
          <span key={slow ? "slow" : at}>{slow ? "Taking a little longer than usual…" : `${steps[at]}…`}</span>
        </span>
        <span className="r-steps" aria-hidden="true">
          {steps.map((step, i) => (
            <i
              key={step}
              className={i < at ? "done" : i === at ? "now" : undefined}
              style={i === at ? ({ "--d": `${seconds / steps.length}s` } as CSSProperties) : undefined}
            />
          ))}
        </span>
        <span className="r-time num">
          {slow ? "Still reading" : `About ${Math.max(1, Math.round(seconds - elapsed))} seconds left`}
        </span>
      </span>
    </button>
  );
}
