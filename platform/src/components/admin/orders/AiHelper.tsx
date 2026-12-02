"use client";

import { AskForTokens } from "@/components/admin/AskForTokens";
import { useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { runWriterToolAction } from "@/app/(admin)/admin/(signed-in)/orders/actions";
import { AiProgress } from "@/components/ai/AiProgress";
import { CopyButton } from "@/components/CopyButton";
import { Icon } from "@/components/icons/Icon";
import { whatsappLink } from "@/modules/content/contact";
import {
  LOW_FIT_SCORE,
  questionsMessage,
  splitPoint,
  type CvAnalysis,
  type FinalCheck,
  type SummaryDraft,
  type WriterTool,
} from "@/modules/ai/writer-tools";
import type { AiHelperResult } from "@/modules/orders/ai-helper.service";

// The client, for sending them the questions (phone only when this member may see it)
type Client = { name: string; phone: string | null };

type Props = {
  orderId: string;
  results: AiHelperResult[];
  clientCvName: string | null;
  latestDraftName: string | null;
  aiPretend: boolean;
  client: Client;
};

const ACCEPT = ".pdf,.docx,.jpg,.jpeg,.png,.webp";

// What the progress bar says while each tool runs (about 20 seconds each)
const STEPS: Record<WriterTool, string[]> = {
  analysis: ["Opening the file", "Reading the CV", "Scoring it against the job", "Writing the analysis"],
  summary: ["Opening the file", "Reading the CV", "Picking out the facts", "Drafting three summaries"],
  "final-check": [
    "Opening the file",
    "Reading the draft",
    "Checking spelling, dates and contacts",
    "Listing what to fix",
  ],
};

// The writer's AI helper: three tools that read a CV and help, never write it. Each keeps its last
// result, so the writer (or Jay) can come back to it without paying again.
export function AiHelper({ orderId, results, clientCvName, latestDraftName, aiPretend, client }: Props) {
  const latest = (tool: WriterTool) => results.find((result) => result.tool === tool) ?? null;
  return (
    <section className="panel ai-helper">
      <div className="panel-head">
        <h2>
          <Icon name="sparkle" /> AI helper
        </h2>
      </div>
      <div className="panel-body">
        <p className="hint-sm">
          The AI reads the CV and helps you: it never writes the CV. Check everything before you use it.
          {aiPretend && " (Pretend mode: sample answers until the Claude API key is added.)"}
        </p>
        <Tool
          orderId={orderId}
          tool="analysis"
          title="Analyse the client's CV"
          what="Score, what to keep, what to fix first, what to ask the client and keywords for the job."
          reads={
            clientCvName
              ? `Reads the client's CV: ${clientCvName}`
              : "The client didn't send a CV: choose one to analyse."
          }
          needsFile={!clientCvName}
          initial={latest("analysis")}
          render={(data, at) => (
            <Analysis data={data as CvAnalysis} ticksKey={`ai-ticks:${orderId}:${at}`} client={client} />
          )}
        />
        <Tool
          orderId={orderId}
          tool="summary"
          title="Draft the professional summary"
          what="Three versions of the profile at the top of the CV, using only facts from the client's CV."
          reads={
            clientCvName ? `Reads the client's CV: ${clientCvName}` : "The client didn't send a CV: choose one to read."
          }
          needsFile={!clientCvName}
          initial={latest("summary")}
          render={(data) => <Summary data={data as SummaryDraft} />}
        />
        <Tool
          orderId={orderId}
          tool="final-check"
          title="Final check before sending"
          what="Spelling, dates, contact details, consistency and anything screening software can't read."
          reads={
            latestDraftName
              ? `Checks your last draft (${latestDraftName}), or choose the new one before sending it.`
              : "Choose your draft (PDF or Word) before you send it."
          }
          needsFile={!latestDraftName}
          initial={latest("final-check")}
          render={(data) => <Check data={data as FinalCheck} />}
        />
      </div>
    </section>
  );
}

type ToolProps = {
  orderId: string;
  tool: WriterTool;
  title: string;
  what: string;
  reads: string;
  needsFile: boolean;
  initial: AiHelperResult | null;
  // `at`: when the result was made, so each result keeps its own ticks
  render: (data: unknown, at: string) => React.ReactNode;
};

function Tool({ orderId, tool, title, what, reads, needsFile, initial, render }: ToolProps) {
  const [result, setResult] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [running, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);

  const run = () => {
    const form = new FormData();
    const picked = file.current?.files?.[0];
    if (picked) form.set("file", picked);
    else if (needsFile) {
      setError("Choose a file first.");
      return;
    }
    setError(null);
    start(async () => {
      const outcome = await runWriterToolAction(orderId, tool, form);
      if (outcome.ok) setResult(outcome.result);
      else setError(outcome.error);
    });
  };

  return (
    <div className="ai-tool">
      <div className="ai-tool-head">
        <div>
          <h3>{title}</h3>
          <p>{what}</p>
          <small>{chosen ? `Will read: ${chosen}` : reads}</small>
        </div>
        <div className="ai-tool-actions">
          <button type="button" className="btn btn-ai btn-sm" onClick={run} disabled={running}>
            <Icon name="sparkle" />
            {running ? "Reading…" : result ? "Run again" : "Run"}
          </button>
          <label className="ai-tool-file">
            <input
              ref={file}
              type="file"
              accept={ACCEPT}
              onChange={(event) => setChosen(event.target.files?.[0]?.name ?? null)}
            />
            {chosen ? "Choose another file" : needsFile ? "Choose file" : "Use a different file"}
          </label>
        </div>
      </div>
      <AiProgress active={running} seconds={20} steps={STEPS[tool]} className="ai-tool-progress" />
      <AskForTokens message={error} />
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="ai-tool-result">
          {render(result.data, String(result.at))}
          <small className="ai-tool-meta">
            {result.by} ·{" "}
            {new Date(result.at).toLocaleString("en-GB", {
              timeZone: "Africa/Nairobi",
              dateStyle: "medium",
              timeStyle: "short",
            })}{" "}
            · read {result.fileName}
          </small>
        </div>
      )}
    </div>
  );
}

function List({ title, items, tone }: { title: string; items: string[]; tone?: "good" | "bad" | "ask" }) {
  if (!items.length) return null;
  return (
    <div className={`ai-list ${tone ?? ""}`}>
      <h4>{title}</h4>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

// Which "Fix first" points the writer has ticked off, kept in this browser per result
const TICKS_EVENT = "ai-ticks";
const subscribeTicks = (changed: () => void) => {
  window.addEventListener("storage", changed);
  window.addEventListener(TICKS_EVENT, changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(TICKS_EVENT, changed);
  };
};
const parseTicks = (raw: string): number[] => {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((n): n is number => typeof n === "number") : [];
  } catch {
    return [];
  }
};

function useTicks(key: string) {
  const raw = useSyncExternalStore(
    subscribeTicks,
    () => localStorage.getItem(key) ?? "[]",
    () => "[]",
  );
  const ticked = useMemo(() => parseTicks(raw), [raw]);
  const toggle = (i: number) => {
    const next = ticked.includes(i) ? ticked.filter((n) => n !== i) : [...ticked, i];
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
    window.dispatchEvent(new Event(TICKS_EVENT));
  };
  return { ticked, toggle };
}

// A point: its headline in bold, the detail folded to two lines when it's long
function Point({ text }: { text: string }) {
  const { head, rest } = splitPoint(text);
  const [open, setOpen] = useState(false);
  const long = rest.length > 160;
  return (
    <div className="ai-point-text">
      {head && <strong>{head}</strong>}
      {rest && <p className={long && !open ? "clamp" : undefined}>{rest}</p>}
      {long && (
        <button type="button" className="text-btn" onClick={() => setOpen(!open)}>
          {open ? "Less" : "More"}
        </button>
      )}
    </div>
  );
}

function Points({
  title,
  items,
  tone,
  ticks,
  actions,
  id,
}: {
  title: string;
  items: string[];
  tone: "good" | "bad" | "ask";
  ticks?: { ticked: number[]; toggle: (i: number) => void };
  actions?: React.ReactNode;
  id?: string;
}) {
  if (!items.length) return null;
  const done = ticks ? ticks.ticked.filter((i) => i < items.length).length : 0;
  return (
    <section className={`ai-points ${tone}`} id={id}>
      <div className="ai-points-head">
        <h4>
          {title} <span className="count">{ticks ? `${done} of ${items.length} done` : items.length}</span>
        </h4>
        {actions && <div className="ai-points-actions">{actions}</div>}
      </div>
      <ol>
        {items.map((item, i) => (
          <li key={i} className={ticks?.ticked.includes(i) ? "done" : undefined}>
            {ticks ? (
              <label className="ai-tick">
                <input type="checkbox" checked={ticks.ticked.includes(i)} onChange={() => ticks.toggle(i)} />
                <span className="num">{i + 1}</span>
              </label>
            ) : (
              <span className="num">{i + 1}</span>
            )}
            <Point text={item} />
          </li>
        ))}
      </ol>
    </section>
  );
}

// The analysis, in the order the writer works: fix, ask, keep, keywords. Folds away to one line.
function Analysis({ data, ticksKey, client }: { data: CvAnalysis; ticksKey: string; client: Client }) {
  const tone = data.score >= 70 ? "good" : data.score >= 45 ? "fair" : "low";
  const ticks = useTicks(ticksKey);
  const message = questionsMessage(client.name, data.askClient);
  const counts = [
    data.fixFirst.length && `${data.fixFirst.length} to fix`,
    data.askClient.length && `${data.askClient.length} to ask`,
    data.strengths.length && `${data.strengths.length} worth keeping`,
  ].filter(Boolean);
  return (
    <details className="ai-analysis" open>
      <summary>
        <span className={`ai-score ${tone}`}>{data.score}/100</span>
        <span className="ai-summary-line">{counts.join(" · ")}</span>
        <span className="ai-fold" aria-hidden="true" />
      </summary>
      <p className="ai-verdict-text">{data.verdict}</p>
      {data.score < LOW_FIT_SCORE && (
        <div className="ai-mismatch" role="note">
          <Icon name="alert" />
          <div>
            <strong>This CV is far from this job ({data.score}/100).</strong> Talk to the client before you start
            writing: agree the target job, or a more realistic one. A rewrite can&apos;t add experience they don&apos;t
            have.
            {data.askClient.length > 0 && (
              <>
                {" "}
                <a className="text-link" href="#ai-ask">
                  See the questions to ask
                </a>
              </>
            )}
          </div>
        </div>
      )}
      <Points title="Fix first" tone="bad" items={data.fixFirst} ticks={ticks} />
      <Points
        id="ai-ask"
        title="Ask the client"
        tone="ask"
        items={data.askClient}
        actions={
          <>
            <CopyButton text={message} label="Copy questions" className="btn btn-ghost btn-sm" />
            {client.phone && (
              <a
                className="btn btn-ghost btn-sm"
                href={whatsappLink(client.phone, message)}
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="whatsapp" size={16} />
                Send on WhatsApp
              </a>
            )}
          </>
        }
      />
      <Points title="Worth keeping" tone="good" items={data.strengths} />
      {data.keywords.length > 0 && (
        <section className="ai-points keys">
          <div className="ai-points-head">
            <h4>
              Keywords to work in <span className="count">{data.keywords.length}</span>
            </h4>
            <div className="ai-points-actions">
              <CopyButton text={data.keywords.join(", ")} label="Copy all" className="btn btn-ghost btn-sm" />
            </div>
          </div>
          <div className="ai-keywords">
            {data.keywords.map((keyword) => (
              <CopyButton key={keyword} text={keyword} label={keyword} className="tag tag-copy" />
            ))}
          </div>
        </section>
      )}
    </details>
  );
}

function Summary({ data }: { data: SummaryDraft }) {
  return (
    <>
      {data.options.map((option) => (
        <div key={option.style} className="ai-option">
          <div className="ai-option-head">
            <strong>{option.style}</strong>
            <CopyButton text={option.text} label="Copy" className="btn btn-ghost btn-sm" />
          </div>
          <p>{option.text}</p>
        </div>
      ))}
      <List title="Confirm with the client (the [brackets])" items={data.toConfirm} tone="ask" />
    </>
  );
}

function Check({ data }: { data: FinalCheck }) {
  return (
    <>
      <p className={data.readyToSend ? "ai-ready ok" : "ai-ready fix"}>
        <Icon name={data.readyToSend ? "check" : "alert"} />
        <span>
          <strong>{data.readyToSend ? "Ready to send" : "Fix before sending"}.</strong> {data.verdict}
        </span>
      </p>
      {data.issues.length > 0 && (
        <table className="ai-issues">
          <thead>
            <tr>
              <th>What</th>
              <th>Where</th>
              <th>Fix</th>
            </tr>
          </thead>
          <tbody>
            {data.issues.map((issue, i) => (
              <tr key={i}>
                <td>
                  <span className="mini-pill">{issue.kind}</span>
                </td>
                <td>{issue.where}</td>
                <td>{issue.fix}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
