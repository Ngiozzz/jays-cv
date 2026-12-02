"use client";

import { JOB_SOURCES_ON } from "@/modules/jobs/intake";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  approveInboxItemAction,
  confirmInboxFieldAction,
  discardInboxItemAction,
  readInboxItemAction,
  rereadInboxItemAction,
  restoreInboxItemAction,
} from "@/app/(admin)/admin/(signed-in)/inbox/actions";
import { ProgressBar } from "@/components/ai/AiProgress";
import { CopyButton } from "@/components/CopyButton";
import { AskForTokens } from "@/components/admin/AskForTokens";
import { Icon } from "@/components/icons/Icon";
import { dailyDigest } from "@/modules/inbox/inbox.digest";
import { NEEDS_CONFIRMING, flagsFor, isClean, type Flag } from "@/modules/inbox/inbox.flags";
import type { InboxCard, InboxData } from "@/modules/inbox/inbox.view";
import type { JobInput } from "@/modules/jobs/jobs.schema";
import type { KnownCompany } from "@/components/admin/jobs/CompanyLogoField";
import { daysUntil, formatDay } from "@/modules/jobs/jobs.rules";
import { WhatsAppBubble } from "@/components/admin/jobs/WhatsAppBubble";
import { FindProof } from "@/components/admin/jobs/FindProof";
import { DragHandle, SortMenu, useCustomOrder, useRowDrag, useSortState } from "@/components/sort/SortMenu";
import { byNewest, bySoonest, byText, CUSTOM, sortItems } from "@/components/sort/sorting";
import { KeyHints, KeysCard, useKeepInView, useListKeys, usePanelKeys } from "@/components/admin/keys/ListKeys";
import { DISCARD_LABEL, InboxDetail } from "./InboxDetail";
import type { ChosenLogo } from "./QuickForm";
import { Foldable, unfold } from "@/components/admin/Foldable";
import { IntakePanel } from "./IntakePanel";
import { ReadingPanel } from "./ReadingPanel";

// The list shows the jobs waiting to be checked (all of them, or only those that need a look), or
// this week's discarded ones. Posters being read and jobs published today have their own parts.
type View = "todo" | "flagged" | "discarded";
type Bucket = "check" | "flagged" | "reading" | "approved" | "discarded";
// The AI reads a few posters at once: quick, without flooding the server
const READ_AT_ONCE = 3;

const SORTS = [
  byNewest("added", "Date added"),
  bySoonest("closing", "Deadline"),
  byText("title", "Job title"),
  byText("employer", "Employer"),
  byText("source", "Source"),
];
type AiFilter = "" | "job" | "unsure" | "none";
const DISCARD_CHOICES = ["not-a-job", "expired", "duplicate", "scam", "unconfirmed", "other"] as const;

type Props = {
  data: InboxData;
  companies: KnownCompany[];
  siteUrl: string;
  aiPretend: boolean;
  sampleFiles: string[];
  // Opens on this item (from Jobs found: "Check in Bulk post")
  initialId?: string | null;
};

// Blank lines typed into "Requirements" are dropped before publishing
const cleanLines = (list: string[]) => list.map((line) => line.trim()).filter(Boolean);
const tidy = (job: JobInput): JobInput => ({
  ...job,
  responsibilities: cleanLines(job.responsibilities),
  requirements: cleanLines(job.requirements),
});

// "Where did you find this advert?" starts as where the poster came from (unless just "Uploaded")
const withSource = (job: JobInput | null, source: string): JobInput | null =>
  job && !job.source && source !== "Uploaded" ? { ...job, source } : job;

export function InboxBoard({ data, companies, siteUrl, aiPretend, sampleFiles, initialId = null }: Props) {
  const router = useRouter();
  const { liveJobs, today } = data;
  // Approve and discard show at once: the job leaves "To check" / "Flagged" before the page refreshes
  const [decided, setDecided] = useState<Record<string, "approved" | "discarded">>({});
  const cards = useMemo(
    () =>
      data.cards.map((card) => {
        const state = decided[card.id];
        return state && card.state !== state ? { ...card, state, decidedToday: true } : card;
      }),
    [data.cards, decided],
  );
  // The tabs stay in view while scrolling, just under the admin's top bar
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const top = document.querySelector<HTMLElement>(".admin-top");
    const bar = barRef.current;
    const root = document.documentElement;
    const measure = () => {
      // Only a header that stays pinned takes room at the top; the redesigned one scrolls away, and
      // counting it left a gap above the tabs that the rows showed through
      const pinned = top && ["sticky", "fixed"].includes(getComputedStyle(top).position);
      root.style.setProperty("--admin-top-h", `${pinned ? top.offsetHeight : 0}px`);
      root.style.setProperty("--inbox-bar-h", `${bar?.offsetHeight ?? 0}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (top) observer.observe(top);
    if (bar) observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  const opening = initialId ? cards.find((card) => card.id === initialId) : undefined;
  const [view, setView] = useState<View>(opening?.state === "discarded" ? "discarded" : "todo");
  const [selectedId, setSelectedId] = useState<string | null>(opening?.id ?? null);
  // Corrections and "Looks right" ticks made on this screen, ahead of the next refresh
  const [edits, setEdits] = useState<Record<string, JobInput>>({});
  const [confirmed, setConfirmed] = useState<Record<string, string[]>>({});
  // Logos added on this screen, saved to the company when the job is approved
  const [logos, setLogos] = useState<Record<string, ChosenLogo>>({});
  const [busy, setBusy] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  // The same message, for a few seconds at the bottom of the screen: the one at the top is often
  // out of sight when you act from further down the list
  const [toastGone, setToastGone] = useState<typeof notice>(null);
  const toast = notice && notice !== toastGone ? notice : null;
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setToastGone(notice), notice.tone === "ok" ? 6000 : 10000);
    return () => clearTimeout(timer);
  }, [notice]);
  const reading = useRef(new Set<string>());
  // The table: filters, sort, search and ticked rows
  const [source, setSource] = useState("");
  const [aiFilter, setAiFilter] = useState<AiFilter>("");
  const [sort, setSort] = useSortState("bulk-post", SORTS, { key: "added", dir: "asc" }, true);
  const [order, setOrder] = useCustomOrder("bulk-post");
  const custom = sort.key === CUSTOM;
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const discardMenu = useRef<HTMLDetailsElement>(null);
  const [bulk, setBulk] = useState<{ done: number; total: number; verb: string } | null>(null);
  // Keys: the highlighted row, the card of every key, and the last discard (U brings it back)
  const [active, setActive] = useState(-1);
  const [keysOpen, setKeysOpen] = useState(false);
  const [lastDiscard, setLastDiscard] = useState<string[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);

  const jobOf = useCallback((card: InboxCard) => edits[card.id] ?? withSource(card.job, card.source), [edits]);
  const flagsOf = useCallback(
    (card: InboxCard): Flag[] => {
      const job = jobOf(card);
      if (card.state !== "check" || !job) return [];
      const earlier = cards.slice(0, cards.indexOf(card));
      return flagsFor(job, {
        today,
        rawText: card.rawText,
        aiScam: card.aiScam,
        unsure: card.unsure,
        checked: [...card.checked, ...(confirmed[card.id] ?? [])],
        liveJobs,
        found: card.pageUrl ? { confirmed: card.aiCheck === "job" && Boolean(card.proofApply) } : undefined,
        earlierPosters: earlier
          .filter((other) => other.state === "check" && other.job)
          .map((other) => ({ title: jobOf(other)?.title ?? "", company: jobOf(other)?.company ?? "" })),
      });
    },
    [cards, confirmed, jobOf, liveJobs, today],
  );

  const viewOf = useCallback(
    (card: InboxCard): Bucket | null => {
      if (card.state === "reading") return "reading";
      if (card.state === "check") return isClean(flagsOf(card)) ? "check" : "flagged";
      if (card.state === "approved") return card.decidedToday ? "approved" : null;
      return "discarded";
    },
    [flagsOf],
  );

  const lists = useMemo(() => {
    const grouped: Record<Bucket | "todo", InboxCard[]> = {
      todo: [],
      check: [],
      flagged: [],
      reading: [],
      approved: [],
      discarded: [],
    };
    for (const card of cards) {
      const key = viewOf(card);
      if (!key) continue;
      grouped[key].push(card);
      if (key === "check" || key === "flagged") grouped.todo.push(card);
    }
    return grouped;
  }, [cards, viewOf]);

  // Jobs that were being read while this page was open: they slide into the list when they're done
  const [seenReading, setSeenReading] = useState<string[]>(() => lists.reading.map((card) => card.id));
  const newlyReading = lists.reading.filter((card) => !seenReading.includes(card.id));
  if (newlyReading.length) setSeenReading([...seenReading, ...newlyReading.map((card) => card.id)]);
  const sources = useMemo(() => [...new Set(cards.map((card) => card.source))].sort(), [cards]);
  const list = useMemo(() => {
    const words = search.trim().toLowerCase();
    const kept = lists[view].filter((card) => {
      const job = jobOf(card);
      if (source && card.source !== source) return false;
      if (aiFilter && (aiFilter === "none" ? card.aiCheck : card.aiCheck !== aiFilter)) return false;
      if (words && !`${job?.title ?? ""} ${job?.company ?? ""} ${card.source}`.toLowerCase().includes(words))
        return false;
      return true;
    });
    const job = (card: InboxCard) => jobOf(card);
    return sortItems(
      kept,
      sort,
      (card, key) => {
        if (key === "added") return cards.indexOf(card);
        if (key === "closing") {
          const due = job(card);
          return due && !due.openEnded ? due.deadline || null : null;
        }
        if (key === "title") return job(card)?.title;
        if (key === "employer") return job(card)?.company;
        return card.source;
      },
      { ids: order, idOf: (card) => card.id },
    );
  }, [lists, view, source, aiFilter, search, sort, jobOf, cards, order]);
  const { rowProps, move } = useRowDrag(
    custom,
    list.map((card) => card.id),
    setOrder,
  );
  // The panel is open only for a job someone clicked
  const selected = selectedId ? (cards.find((card) => card.id === selectedId) ?? null) : null;
  const steps = useMemo(() => (selected && !list.includes(selected) ? [selected] : list), [selected, list]);
  const position = { index: selected ? Math.max(0, steps.indexOf(selected)) : 0, total: steps.length };
  const pickable = list.filter((card) => card.state === "check");
  const pickedCards = cards.filter((card) => picked.has(card.id) && card.state === "check");
  const riskyPicked = pickedCards.filter((card) =>
    flagsOf(card).some((flag) => NEEDS_CONFIRMING.includes(flag.key)),
  ).length;
  const allPicked = pickable.length > 0 && pickable.every((card) => picked.has(card.id));
  const togglePick = (id: string) =>
    setPicked((now) => {
      const next = new Set(now);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pickAll = (on: boolean) =>
    setPicked((now) => {
      const next = new Set(now);
      for (const card of pickable) {
        if (on) next.add(card.id);
        else next.delete(card.id);
      }
      return next;
    });

  const refresh = useCallback(() => router.refresh(), [router]);

  // ---------- reading: a few posters at a time, picked up again whenever the page opens ----------
  useEffect(() => {
    const waiting = lists.reading.filter((card) => !reading.current.has(card.id));
    const free = READ_AT_ONCE - reading.current.size;
    waiting.slice(0, Math.max(0, free)).forEach((card) => {
      reading.current.add(card.id);
      void readInboxItemAction(card.id).then((result) => {
        reading.current.delete(card.id);
        if (!result.ok) setNotice({ tone: "error", text: result.error });
        refresh();
      });
    });
  }, [lists.reading, refresh]);

  const go = useCallback(
    (step: 1 | -1) => {
      const next = steps[position.index + step];
      if (next) setSelectedId(next.id);
      setDiscardOpen(false);
    },
    [steps, position.index],
  );

  const nextAfter = (card: InboxCard) => {
    const index = list.indexOf(card);
    return list[index + 1] ?? list[index - 1] ?? null;
  };

  // ---------- decisions ----------
  const approve = useCallback(
    async (card: InboxCard, quiet = false) => {
      const job = jobOf(card);
      if (!job) return false;
      const risky = flagsOf(card).filter((flag) => NEEDS_CONFIRMING.includes(flag.key));
      if (!quiet && risky.length) {
        const question =
          risky[0].key === "scam"
            ? "This advert shows scam signs. Publishing it could hurt Jay CVS's name. Publish anyway?"
            : risky[0].key === "duplicate"
              ? `${risky[0].more} Only publish if it's a different job. Publish?`
              : `${risky[0].more} Publish anyway?`;
        if (!window.confirm(question)) return false;
      }
      setBusy(true);
      const logo = logos[card.id];
      const logoForm = logo ? new FormData() : null;
      if (logo) logoForm?.set("companyLogo", logo.file);
      const result = await approveInboxItemAction(card.id, tidy(job), logoForm);
      setBusy(false);
      if (!result.ok) {
        setNotice({ tone: "error", text: result.error });
        return false;
      }
      setDecided((current) => ({ ...current, [card.id]: "approved" }));
      if (!quiet) {
        setNotice({ tone: "ok", text: `Published: ${job.title}. Added to today's channel post.` });
        setSelectedId(nextAfter(card)?.id ?? null);
      }
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nextAfter reads the current list on purpose
    [flagsOf, jobOf, list, logos],
  );

  const discardQuietly = async (card: InboxCard, reason: string) => {
    const job = jobOf(card);
    const result = await discardInboxItemAction(card.id, reason, job ? tidy(job) : null);
    if (result.ok) setDecided((current) => ({ ...current, [card.id]: "discarded" }));
    return result;
  };

  const discard = async (card: InboxCard, reason: string) => {
    setBusy(true);
    const result = await discardQuietly(card, reason);
    setBusy(false);
    setDiscardOpen(false);
    if (!result.ok) return setNotice({ tone: "error", text: result.error });
    setLastDiscard([card.id]);
    setNotice({ tone: "ok", text: `Discarded: ${DISCARD_LABEL[reason] ?? reason}. Press U to undo.` });
    setSelectedId(nextAfter(card)?.id ?? null);
    refresh();
  };

  // ---------- ticked rows: publish or discard them all, with a progress bar ----------
  const publishPicked = async () => {
    const chosen = pickedCards;
    if (!chosen.length) return;
    const risky = chosen.filter((card) => flagsOf(card).some((flag) => NEEDS_CONFIRMING.includes(flag.key)));
    const question = risky.length
      ? `${risky.length} of these ${risky.length === 1 ? "has" : "have"} a scam, duplicate or deadline warning (${risky
          .slice(0, 3)
          .map((card) => jobOf(card)?.title ?? "")
          .join(", ")}${risky.length > 3 ? "…" : ""}). Publish all ${chosen.length} anyway?`
      : `Publish these ${chosen.length} job${chosen.length === 1 ? "" : "s"} on the website now?`;
    if (!window.confirm(question)) return;
    setBulk({ done: 0, total: chosen.length, verb: "Publishing" });
    let published = 0;
    const failed: string[] = [];
    for (const [index, card] of chosen.entries()) {
      if (await approve(card, true)) published++;
      else failed.push(jobOf(card)?.title || "A job");
      setBulk({ done: index + 1, total: chosen.length, verb: "Publishing" });
    }
    setBulk(null);
    setPicked(new Set());
    setNotice({
      tone: failed.length && !published ? "error" : "ok",
      text: [
        `Published ${published} job${published === 1 ? "" : "s"}. They're in today's channel post below.`,
        failed.length ? `Not published (open them to see why): ${failed.join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    });
    refresh();
  };

  // Choosing a reason in the Discard menu discards the ticked jobs with that reason
  const discardPicked = async (bulkReason: string) => {
    if (discardMenu.current) discardMenu.current.open = false;
    const chosen = pickedCards;
    if (!chosen.length) return;
    setBulk({ done: 0, total: chosen.length, verb: "Discarding" });
    let discarded = 0;
    const gone: string[] = [];
    for (const [index, card] of chosen.entries()) {
      if ((await discardQuietly(card, bulkReason)).ok) {
        discarded++;
        gone.push(card.id);
      }
      setBulk({ done: index + 1, total: chosen.length, verb: "Discarding" });
    }
    setLastDiscard(gone);
    setBulk(null);
    setPicked(new Set());
    setNotice({
      tone: "ok",
      text: `Discarded ${discarded} job${discarded === 1 ? "" : "s"} (${DISCARD_LABEL[bulkReason] ?? bulkReason}). Press U to undo, or restore any of them from the Discarded tab.`,
    });
    refresh();
  };

  const onApproveSelected = async () => {
    if (selected && (await approve(selected))) refresh();
  };

  // U: the last discard comes straight back
  const undo = async () => {
    const ids = lastDiscard;
    if (!ids.length || busy) return;
    setLastDiscard([]);
    setBusy(true);
    for (const id of ids) await restoreInboxItemAction(id);
    setBusy(false);
    setDecided((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !ids.includes(id))));
    setNotice({ tone: "ok", text: `Brought back ${ids.length} job${ids.length === 1 ? "" : "s"}.` });
    refresh();
  };

  // ---------- keyboard: the same keys as every list (see ListKeys) ----------
  const openRow = (index: number, discarding = false) => {
    const card = list[index];
    if (!card) return;
    setActive(index);
    setSelectedId(card.id);
    setDiscardOpen(discarding && card.state === "check");
  };
  useListKeys({
    count: list.length,
    active,
    setActive,
    enabled: !busy && !bulk,
    onOpen: (index) => openRow(index),
    onToggle: (index) => list[index]?.state === "check" && togglePick(list[index].id),
    onDiscard: (index) => openRow(index, true),
    onPublish: (index) => {
      const card = list[index];
      // Published from the list: stay on the list (approve would open the next job)
      if (card?.state === "check")
        void approve(card).then((done) => {
          if (!done) return;
          setSelectedId(null);
          refresh();
        });
    },
    onUndo: () => void undo(),
    onSearch: () => searchRef.current?.focus(),
    onMove: custom ? (index, by) => list[index] && move(list[index].id, by) : undefined,
    onHelp: () => setKeysOpen(true),
  });
  useKeepInView(active);
  usePanelKeys({
    enabled: Boolean(selected) && !busy,
    onStep: go,
    onDiscard: () => selected?.state === "check" && setDiscardOpen(true),
    onPublish: () => selected?.state === "check" && void onApproveSelected(),
  });

  const digestJobs = lists.approved
    .map((card) => ({ job: jobOf(card), slug: card.jobSlug }))
    .filter((entry): entry is { job: JobInput; slug: string } => Boolean(entry.job && entry.slug))
    .map(({ job, slug }) => ({
      title: job.title,
      company: job.company,
      location: job.location,
      deadline: job.deadline,
      slug,
    }));
  const digest = dailyDigest(digestJobs, today, siteUrl);

  const waiting = lists.todo.length;
  const step = waiting || lists.reading.length ? 2 : lists.approved.length ? 3 : 1;
  const goTo = (id: string) => {
    unfold(id.replace("bulk-", "bulk:"));
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const switchView = (next: View) => {
    setView(next);
    setSelectedId(null);
    setDiscardOpen(false);
    setPicked(new Set());
  };

  return (
    <>
      <header className="bulk-head">
        <h1>Bulk post</h1>
        <p>
          Today, {formatDay(today)}: <b className="num">{waiting}</b> to check ·{" "}
          <b className="num">{lists.approved.length}</b> published · {lists.discarded.length} discarded this week
        </p>
      </header>

      {/* The day in three steps; each one takes you to its part of the page */}
      <nav className="bulk-steps" aria-label="Steps">
        {[
          {
            n: 1,
            id: "bulk-add",
            label: "Add posters",
            sub: lists.reading.length ? `${lists.reading.length} being read` : "Drop, paste or choose",
          },
          {
            n: 2,
            id: "bulk-check",
            label: "Check and publish",
            sub: waiting ? `${waiting} waiting` : "Nothing waiting",
          },
          {
            n: 3,
            id: "bulk-share",
            label: "Share on WhatsApp",
            sub: `${lists.approved.length} job${lists.approved.length === 1 ? "" : "s"} in today's post`,
          },
        ].map((item) => (
          <button
            key={item.n}
            type="button"
            className={item.n < step ? "bulk-step is-done" : item.n === step ? "bulk-step is-now" : "bulk-step"}
            aria-current={item.n === step ? "step" : undefined}
            onClick={() => goTo(item.id)}
          >
            <span className="bulk-step-n">{item.n < step ? <Icon name="check" size={14} /> : item.n}</span>
            <span>
              <b>{item.label}</b>
              <small>{item.sub}</small>
            </span>
          </button>
        ))}
      </nav>

      <Foldable
        id="bulk-add"
        storeKey="bulk:add"
        head={
          <>
            <h2>Add posters</h2>
            <span className="fold-sum">Drop, paste or choose today&apos;s posters</span>
          </>
        }
      >
        <div className="fold-body">
          <IntakePanel
            aiPretend={aiPretend}
            sampleFiles={sampleFiles}
            tokens={data.tokens}
            onAdded={(count) => {
              setNotice({
                tone: "ok",
                text: `${count} poster${count > 1 ? "s" : ""} added. The AI is reading them now.`,
              });
              refresh();
            }}
          />
        </div>
      </Foldable>
      <ReadingPanel
        cards={lists.reading}
        tokensPerPoster={data.tokens?.perPoster ?? null}
        onOpen={(id) => setSelectedId(id)}
      />

      {notice && (
        <p className={notice.tone === "ok" ? "notice" : "notice notice-error"} role="status">
          {notice.text}
        </p>
      )}
      {toast && (
        <div className={toast.tone === "ok" ? "toast inbox-toast" : "toast inbox-toast is-error"} aria-hidden="true">
          <Icon name={toast.tone === "ok" ? "check" : "info"} />
          <span>{toast.text}</span>
          {toast.tone === "ok" && toast.text.startsWith("Discarded") && lastDiscard.length > 0 && (
            <button type="button" className="toast-btn" onClick={() => void undo()} disabled={busy}>
              Undo
            </button>
          )}
        </div>
      )}
      <AskForTokens message={notice?.text} />

      <Foldable
        id="bulk-check"
        storeKey="bulk:check"
        head={
          <>
            <h2>{view === "discarded" ? "Discarded this week" : "Check and publish"}</h2>
            <span className="fold-sum num">
              {view === "discarded"
                ? `${lists.discarded.length} discarded`
                : waiting
                  ? `${waiting} waiting${lists.flagged.length ? ` · ${lists.flagged.length} need a look` : ""}`
                  : "Nothing waiting"}
            </span>
          </>
        }
      >
        <div className="inbox-bar bulk-tools" ref={barRef}>
          <div className="seg" role="group" aria-label="Show">
            <button type="button" aria-pressed={view === "todo"} onClick={() => switchView("todo")}>
              All <span className="num">{waiting}</span>
            </button>
            <button
              type="button"
              aria-pressed={view === "flagged"}
              className={lists.flagged.length ? "has-alert" : undefined}
              onClick={() => switchView("flagged")}
            >
              Needs a look <span className="num">{lists.flagged.length}</span>
            </button>
            {view === "discarded" && (
              <button type="button" aria-pressed="true">
                Discarded <span className="num">{lists.discarded.length}</span>
              </button>
            )}
          </div>
          <div className="inbox-filters">
            <label className="inbox-search">
              <Icon name="search" size={16} />
              <span className="sr-only">Search</span>
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search"
              />
            </label>
            {sources.length > 1 && (
              <label>
                <span>Source</span>
                <select value={source} onChange={(event) => setSource(event.target.value)}>
                  <option value="">All</option>
                  {sources.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {JOB_SOURCES_ON && (
              <label>
                <span>AI check</span>
                <select value={aiFilter} onChange={(event) => setAiFilter(event.target.value as AiFilter)}>
                  <option value="">Any</option>
                  <option value="job">Real jobs</option>
                  <option value="unsure">Not sure</option>
                  <option value="none">Not checked</option>
                </select>
              </label>
            )}
            <SortMenu options={SORTS} value={sort} onChange={setSort} custom />
          </div>
        </div>

        <div className="inbox-table-panel">
          {pickable.length > 0 && (
            <div className={pickedCards.length || bulk ? "inbox-bulk is-active" : "inbox-bulk"}>
              <label className="inbox-check-all">
                <input type="checkbox" checked={allPicked} onChange={(event) => pickAll(event.target.checked)} />
                {pickedCards.length ? (
                  <span className="num">
                    <b>{pickedCards.length}</b> of {pickable.length} selected
                  </span>
                ) : (
                  `Select all ${pickable.length}`
                )}
              </label>
              {pickedCards.length > 0 && (
                <>
                  <button
                    type="button"
                    className="sel-clear"
                    onClick={() => setPicked(new Set())}
                    disabled={Boolean(bulk)}
                  >
                    Clear
                  </button>
                  {riskyPicked > 0 && (
                    <span className="sel-warn">
                      <span className="dot" aria-hidden="true" />
                      {riskyPicked} {riskyPicked === 1 ? "has a warning" : "have warnings"}
                    </span>
                  )}
                  <div className="sel-acts">
                    <details className="row-menu sel-discard" ref={discardMenu}>
                      <summary className={bulk || busy ? "btn btn-ghost btn-sm is-off" : "btn btn-ghost btn-sm"}>
                        {bulk?.verb === "Discarding" ? (
                          <span className="spin" aria-hidden="true" />
                        ) : (
                          <Icon name="trash" size={16} />
                        )}
                        Discard {pickedCards.length}
                        <Icon name="chevron-down" size={14} />
                      </summary>
                      <div className="row-menu-list" role="menu">
                        <p className="sel-menu-head">Why discard them?</p>
                        {DISCARD_CHOICES.map((reason) => (
                          <button
                            key={reason}
                            type="button"
                            role="menuitem"
                            disabled={Boolean(bulk) || busy}
                            onClick={() => void discardPicked(reason)}
                          >
                            {DISCARD_LABEL[reason] ?? reason}
                          </button>
                        ))}
                      </div>
                    </details>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={publishPicked}
                      disabled={Boolean(bulk) || busy}
                    >
                      {bulk?.verb === "Publishing" ? (
                        <span className="spin" aria-hidden="true" />
                      ) : (
                        <Icon name="upload" size={16} />
                      )}
                      Publish {pickedCards.length}
                    </button>
                  </div>
                </>
              )}
              {/* Inside the bar, so it stays in sight (and never under it) while the list scrolls */}
              {bulk && (
                <ProgressBar
                  className="ai-progress inbox-progress"
                  percent={Math.round((bulk.done / Math.max(1, bulk.total)) * 100)}
                  label={`${bulk.verb} ${bulk.done} of ${bulk.total}…`}
                  ariaLabel="Jobs done"
                />
              )}
            </div>
          )}
          {bulk && !pickable.length && (
            <ProgressBar
              className="ai-progress inbox-progress"
              percent={Math.round((bulk.done / Math.max(1, bulk.total)) * 100)}
              label={`${bulk.verb} ${bulk.done} of ${bulk.total}…`}
              ariaLabel="Jobs done"
            />
          )}

          {list.length ? (
            <div className="table-wrap-admin">
              <table className="admin-table inbox-table bulk-table">
                <thead className="sr-only">
                  <tr>
                    {custom && <th>Move</th>}
                    <th>Select</th>
                    <th>Advert</th>
                    <th>Job</th>
                    <th>Deadline</th>
                    <th>Check</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((card, index) => (
                    <InboxRow
                      key={card.id}
                      active={index === active}
                      custom={custom}
                      fresh={seenReading.includes(card.id)}
                      dragProps={rowProps(card.id)}
                      card={card}
                      job={jobOf(card)}
                      flags={flagsOf(card)}
                      today={today}
                      picked={picked.has(card.id)}
                      onPick={() => togglePick(card.id)}
                      onOpen={() => openRow(index)}
                      onDiscard={() => openRow(index, true)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyTable
              view={view}
              filtered={lists[view].length > 0}
              hasPosters={cards.length > 0}
              reading={lists.reading.length}
              onShare={() => goTo("bulk-share")}
            />
          )}
        </div>
        <div className="bulk-under">
          {view === "discarded" ? (
            <button type="button" className="link-btn" onClick={() => switchView("todo")}>
              Back to the jobs to check
            </button>
          ) : (
            lists.discarded.length > 0 && (
              <span>
                {lists.discarded.length} discarded this week ·{" "}
                <button type="button" className="link-btn" onClick={() => switchView("discarded")}>
                  Show them
                </button>{" "}
                (you can bring one back)
              </span>
            )
          )}
          <KeyHints onShowAll={() => setKeysOpen(true)} />
        </div>
      </Foldable>

      <KeysCard open={keysOpen} onClose={() => setKeysOpen(false)} />

      <Foldable
        id="bulk-share"
        storeKey="bulk:share"
        head={
          <>
            <h2>Published today</h2>
            <span className="fold-sum num">
              {lists.approved.length
                ? `${lists.approved.length} job${lists.approved.length === 1 ? "" : "s"} · today's channel post is ready to copy`
                : "Nothing yet"}
            </span>
          </>
        }
      >
        {lists.approved.length ? (
          <div className="bulk-share fold-body">
            <div className="bulk-pub-list">
              {lists.approved.map((card) => {
                const job = jobOf(card);
                return (
                  <div key={card.id} className="bulk-pub">
                    <button type="button" className="bulk-pub-open" onClick={() => setSelectedId(card.id)}>
                      <span className="bulk-thumb small">
                        {card.posterUrl ? (
                          <img src={card.posterUrl} alt="" loading="lazy" />
                        ) : (
                          <Icon name="globe" size={16} />
                        )}
                      </span>
                      <span className="bulk-pub-text">
                        <b>{job?.title || "Untitled job"}</b>
                        <small>
                          {[
                            job?.company,
                            job && !job.openEnded && job.deadline
                              ? `Deadline ${formatDay(job.deadline)}`
                              : "Open until filled",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      </span>
                    </button>
                    {card.jobSlug && (
                      <a
                        className="bulk-pub-live"
                        href={`${siteUrl}/jobs/${card.jobSlug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Live ↗
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
            <aside className="bulk-post">
              <div className="bulk-post-head">
                <div>
                  <h3>Today&apos;s channel post</h3>
                  <p>Every job published today in one message, with links back to the website</p>
                </div>
                <CopyButton text={digest} label="Copy post" />
              </div>
              <WhatsAppBubble text={digest} />
            </aside>
          </div>
        ) : (
          <p className="bulk-none">
            Nothing published yet today. Jobs you approve show here, with today&apos;s post for the WhatsApp channel
            ready to copy.
          </p>
        )}
        <div className="bulk-under">
          <span />
          <Link className="link-btn" href="/admin/jobs">
            Open the Job board
          </Link>
        </div>
      </Foldable>

      {selected && (
        <JobPanel
          openId={selected.id}
          onClose={() => {
            // Back on the list, the highlight is on the job that was open
            const index = list.indexOf(selected);
            if (index >= 0) setActive(index);
            setSelectedId(null);
          }}
        >
          <InboxDetail
            card={selected}
            job={jobOf(selected)}
            flags={flagsOf(selected)}
            unsure={selected.unsure.filter(
              (field) => !selected.checked.includes(field) && !(confirmed[selected.id] ?? []).includes(field),
            )}
            position={position}
            busy={busy}
            onStep={go}
            onChange={(job) => setEdits((current) => ({ ...current, [selected.id]: job }))}
            companies={companies}
            today={data.today}
            logo={logos[selected.id] ?? null}
            onLogo={(logo) => setLogos((current) => ({ ...current, [selected.id]: logo }))}
            onConfirm={(field) => {
              setConfirmed((current) => ({ ...current, [selected.id]: [...(current[selected.id] ?? []), field] }));
              void confirmInboxFieldAction(selected.id, field);
            }}
            onApprove={() => void onApproveSelected()}
            onDiscard={(reason) => void discard(selected, reason)}
            onRestore={async () => {
              await restoreInboxItemAction(selected.id);
              setDecided(({ [selected.id]: _was, ...rest }) => rest);
              setSelectedId(null);
              setView("todo");
              refresh();
            }}
            onReread={async (caption) => {
              const result = await rereadInboxItemAction(selected.id, caption);
              if (!result.ok) return setNotice({ tone: "error", text: result.error });
              // The new reading replaces any corrections made to the old one
              setEdits(({ [selected.id]: _old, ...rest }) => rest);
              setConfirmed(({ [selected.id]: _done, ...rest }) => rest);
              refresh();
            }}
            discardOpen={discardOpen}
            setDiscardOpen={setDiscardOpen}
          />
          <p className="kbd-help">
            Keys: <kbd>←</kbd>/<kbd>→</kbd> previous / next · <kbd>D</kbd> discard · <kbd>Shift</kbd>+<kbd>P</kbd>{" "}
            publish · <kbd>Esc</kbd> back to the list
          </p>
        </JobPanel>
      )}
    </>
  );
}

function InboxRow(props: {
  active: boolean;
  custom: boolean;
  // Just read while the page was open: it slides in
  fresh: boolean;
  dragProps: React.HTMLAttributes<HTMLTableRowElement>;
  card: InboxCard;
  job: JobInput | null;
  flags: Flag[];
  today: string;
  picked: boolean;
  onPick: () => void;
  onOpen: () => void;
  onDiscard: () => void;
}) {
  const { card, job, flags, today } = props;
  const warnings = flags.filter((flag) => flag.level !== "info");
  const checking = card.state === "check";
  const days = job && !job.openEnded && job.deadline ? daysUntil(job.deadline, today) : null;
  const where = [
    job?.company || "Employer not set",
    job?.location && job.location !== "Not specified" ? job.location : null,
  ].filter(Boolean);
  const from = [
    card.source !== "Uploaded" ? card.source : null,
    card.part ? `Job ${card.part.index} of ${card.part.total} on one poster` : null,
  ].filter(Boolean);
  return (
    <tr
      data-key-row
      className={
        [props.picked && "is-picked", props.active && "is-active", props.fresh && "is-fresh"]
          .filter(Boolean)
          .join(" ") || undefined
      }
      {...props.dragProps}
    >
      {props.custom && (
        <td className="col-drag">
          <DragHandle />
        </td>
      )}
      <td className="inbox-col-pick">
        {checking && (
          <label className="pick-target">
            <input
              type="checkbox"
              aria-label={`Select ${job?.title ?? "job"}`}
              checked={props.picked}
              onChange={props.onPick}
            />
          </label>
        )}
      </td>
      <td className="bulk-col-thumb">
        <button type="button" className="bulk-thumb" onClick={props.onOpen} tabIndex={-1} aria-hidden="true">
          {card.posterUrl ? (
            <img src={card.posterUrl} alt="" loading="lazy" />
          ) : (
            <span>{card.pageUrl && /\.pdf(\?|#|$)/i.test(card.pageUrl) ? "PDF" : card.pdfUrl ? "PDF" : "Web"}</span>
          )}
        </button>
      </td>
      <td>
        <button type="button" className="inbox-title" onClick={props.onOpen}>
          {job?.title || "Untitled job"}
        </button>
        <small className="inbox-sub">{where.join(" · ")}</small>
        {from.length > 0 && <small className="bulk-from">{from.join(" · ")}</small>}
        {(card.state === "check" && card.proofApply) || card.aiCheckReason ? (
          <span className="q-flags">
            {checking && <FindProof apply={card.proofApply} deadline={null} posted={null} pageUrl={null} compact />}
            {card.aiCheckReason && (
              <span className={card.aiCheck === "job" ? "inbox-ai ok" : "inbox-ai"} title={card.aiCheckReason}>
                AI: {card.aiCheckReason}
              </span>
            )}
          </span>
        ) : null}
      </td>
      <td className="bulk-col-when">
        {job?.openEnded ? (
          <b>Open until filled</b>
        ) : job?.deadline ? (
          <>
            <b className="num">{formatDay(job.deadline)}</b>
            <small className={days !== null && days < 3 ? "is-soon" : undefined}>
              {days === null
                ? ""
                : days < 0
                  ? "Already closed"
                  : days === 0
                    ? "Closes today"
                    : days === 1
                      ? "1 day left"
                      : `${days} days left`}
            </small>
          </>
        ) : (
          <>
            <b>Not on the poster</b>
            <small>Add it before publishing</small>
          </>
        )}
      </td>
      <td className="bulk-col-check">
        {checking &&
          (warnings.length ? (
            <>
              <span className="bulk-check warn">Needs a look</span>
              <small title={warnings.map((flag) => flag.more).join(" ")}>
                {warnings.map((flag) => flag.text).join(", ")}
              </small>
            </>
          ) : (
            <>
              <span className="bulk-check ok">Looks right</span>
              <small>Ready to publish</small>
            </>
          ))}
        {card.state === "discarded" && (
          <span className="bulk-check gone">{DISCARD_LABEL[card.discardReason ?? "other"]}</span>
        )}
      </td>
      <td className="bulk-col-acts">
        <button type="button" className="btn btn-ghost btn-sm" onClick={props.onOpen}>
          {checking ? "Check" : "Open"}
        </button>
        {checking && (
          <button type="button" className="btn btn-quiet btn-sm" onClick={props.onDiscard}>
            Discard
          </button>
        )}
      </td>
    </tr>
  );
}

// One job, opened from the table: the full edit form with the poster or advert beside it
// openId: the job showing. Each new job (after publishing, discarding or ← →) starts at the top,
// at its title, not where the last one was scrolled to.
function JobPanel({ children, onClose, openId }: { children: React.ReactNode; onClose: () => void; openId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => {
    // The panel, and the advert and details halves that scroll on their own, all go back to the top
    for (const box of [
      dialog.current,
      body.current,
      ...(body.current?.querySelectorAll(".sheet-source, .sheet-work") ?? []),
    ])
      if (box) box.scrollTop = 0;
    // Keys keep working (the title box isn't focused, so A and D don't type into it)
    const top = body.current?.querySelector<HTMLElement>(".sheet-bar");
    if (top) {
      top.tabIndex = -1;
      top.focus({ preventScroll: true });
    }
  }, [openId]);
  return (
    <dialog ref={dialog} className="admin-dialog inbox-panel" onClose={onClose} aria-label="Job">
      <button
        type="button"
        className="icon-btn inbox-panel-close"
        onClick={() => dialog.current?.close()}
        title="Back to the list (Esc)"
      >
        <Icon name="x" />
      </button>
      <div className="inbox-panel-body" ref={body}>
        {children}
      </div>
    </dialog>
  );
}

function EmptyTable(props: {
  view: View;
  filtered: boolean;
  hasPosters: boolean;
  reading: number;
  onShare: () => void;
}) {
  const [title, text] = props.filtered
    ? ["Nothing matches", "Clear the search or pick another source."]
    : props.view === "discarded"
      ? ["Nothing discarded this week", "Jobs you discard are kept here for a week, in case you want one back."]
      : props.view === "flagged"
        ? ["Nothing needs a look", "Every job waiting has everything it needs."]
        : props.reading
          ? ["Nothing to check yet", "The jobs being read show here as soon as the AI is done."]
          : !props.hasPosters
            ? [
                "No jobs yet",
                JOB_SOURCES_ON
                  ? "Add posters above, or let your job sources find some."
                  : "Add the posters you've found above: drop, paste or choose them.",
              ]
            : ["All caught up", "Every job has been published or discarded."];
  return (
    <div className="d-empty bulk-empty">
      <Icon name="inbox" />
      <h2>{title}</h2>
      <p>{text}</p>
      {title === "All caught up" && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={props.onShare}>
          Go to today&apos;s channel post
        </button>
      )}
    </div>
  );
}
