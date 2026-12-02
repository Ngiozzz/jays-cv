"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/icons/Icon";

// The same keys on every admin list: move with the arrows, open with Enter, tick with Space, discard
// with D then a number for the reason, publish with Shift+P, undo with U, search with /, all keys with ?.
// A slip costs nothing: discards can be undone, and publishing needs Shift.

// Why a job is discarded, in the order of the number keys
export const DISCARD_ORDER = [
  { key: "not-a-job", label: "Not a job advert" },
  { key: "expired", label: "Deadline passed" },
  { key: "duplicate", label: "Duplicate" },
  { key: "scam", label: "Possible scam" },
  { key: "unconfirmed", label: "Couldn't confirm it's real and open" },
  { key: "other", label: "Other" },
] as const;

// Typing in a box: keys are letters, not shortcuts
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || ["TEXTAREA", "SELECT"].includes(target.tagName)) return true;
  return target.tagName === "INPUT" && !["checkbox", "radio", "button"].includes((target as HTMLInputElement).type);
}

const plain = (event: KeyboardEvent) => !event.metaKey && !event.ctrlKey && !event.altKey;
const panelOpen = () => Boolean(document.querySelector("dialog[open]"));

type ListKeys = {
  count: number;
  active: number;
  setActive: (index: number) => void;
  // Off while something is being done (publishing, discarding)
  enabled?: boolean;
  onOpen: (index: number) => void;
  onToggle?: (index: number) => void;
  onDiscard?: (index: number) => void;
  onPublish?: (index: number) => void;
  onUndo?: () => void;
  onSearch?: () => void;
  // Custom order: Alt+↑/↓ moves the highlighted row
  onMove?: (index: number, by: 1 | -1) => void;
  onHelp: () => void;
};

// Keys on the list itself (a job panel, when open, has its own)
export function useListKeys(options: ListKeys) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const o = latest.current;
      if (o.enabled === false || panelOpen() || isTyping(event.target)) return;
      if (event.key === "?") return (event.preventDefault(), o.onHelp());
      const at = o.active;
      const has = at >= 0 && at < o.count;
      if (event.altKey && has && o.onMove && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault();
        const by = event.key === "ArrowUp" ? -1 : 1;
        if (at + by < 0 || at + by >= o.count) return;
        o.onMove(at, by);
        o.setActive(at + by);
        return;
      }
      if (!plain(event)) return;
      const key = event.key;
      if (key === "ArrowDown" || key === "j") o.setActive(Math.min(o.count - 1, at + 1));
      else if (key === "ArrowUp" || key === "k") o.setActive(Math.max(0, at - 1));
      else if (key === "Home") o.setActive(0);
      else if (key === "End") o.setActive(o.count - 1);
      else if (key === "Enter" && has) o.onOpen(at);
      else if (key === " " && has && o.onToggle) o.onToggle(at);
      else if ((key === "d" || key === "D") && !event.shiftKey && has && o.onDiscard) o.onDiscard(at);
      else if (key === "P" && event.shiftKey && has && o.onPublish) o.onPublish(at);
      else if ((key === "u" || key === "U") && o.onUndo) o.onUndo();
      else if (key === "/" && o.onSearch) o.onSearch();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

// The highlighted row stays in view as it moves
export function useKeepInView(active: number, selector = "[data-key-row]") {
  useEffect(() => {
    if (active < 0) return;
    document.querySelectorAll(selector)[active]?.scrollIntoView({ block: "nearest" });
  }, [active, selector]);
}

type PanelKeys = {
  enabled?: boolean;
  onStep: (by: 1 | -1) => void;
  onDiscard?: () => void;
  onPublish?: () => void;
};

// Keys inside an open job: ← → (or J / K) previous / next, D discard, Shift+P publish, Esc closes
export function usePanelKeys(options: PanelKeys) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const o = latest.current;
      if (o.enabled === false || isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key;
      if (key === "ArrowRight" || key === "j") o.onStep(1);
      else if (key === "ArrowLeft" || key === "k") o.onStep(-1);
      else if ((key === "d" || key === "D") && !event.shiftKey && o.onDiscard) o.onDiscard();
      else if (key === "P" && event.shiftKey && o.onPublish) o.onPublish();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

// Picking why to discard: a number key picks and discards at once; Enter takes the one chosen
export function DiscardReasons(props: {
  suggested?: string;
  busy: boolean;
  onCancel: () => void;
  onDiscard: (reason: string) => void;
}) {
  const [reason, setReason] = useState<string>(
    DISCARD_ORDER.some((choice) => choice.key === props.suggested) ? props.suggested! : "not-a-job",
  );
  const latest = useRef({ ...props, reason });
  useEffect(() => {
    latest.current = { ...props, reason };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const o = latest.current;
      if (o.busy || isTyping(event.target) || !plain(event)) return;
      const number = Number(event.key);
      if (number >= 1 && number <= DISCARD_ORDER.length) o.onDiscard(DISCARD_ORDER[number - 1].key);
      else if (event.key === "Enter") o.onDiscard(o.reason);
      else if (event.key === "Backspace") o.onCancel();
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Before the panel's own keys, so Enter and the numbers belong to this choice
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  return (
    <fieldset className="reason-pick reason-keys">
      <legend>
        Why discard it? <small>Press a number, or Enter for the one chosen</small>
      </legend>
      {DISCARD_ORDER.map((choice, index) => (
        <label key={choice.key}>
          <input
            type="radio"
            name="discard-reason"
            checked={reason === choice.key}
            onChange={() => setReason(choice.key)}
          />
          <kbd>{index + 1}</kbd> {choice.label}
        </label>
      ))}
      <div className="reason-keys-actions">
        <button type="button" className="btn btn-ghost" onClick={props.onCancel}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={() => props.onDiscard(reason)} disabled={props.busy}>
          <Icon name="trash" size={16} />
          Discard
        </button>
      </div>
    </fieldset>
  );
}

// ---------- the hint bar and the card of every key ----------

const HINTS_KEY = "jaycvs:key-hints-hidden";
const HINTS_EVENT = "jaycvs:key-hints";
const subscribeHints = (changed: () => void) => {
  window.addEventListener("storage", changed);
  window.addEventListener(HINTS_EVENT, changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(HINTS_EVENT, changed);
  };
};

function useHintsHidden(): [boolean, (hidden: boolean) => void] {
  const hidden = useSyncExternalStore(
    subscribeHints,
    () => localStorage.getItem(HINTS_KEY) === "1",
    () => false,
  );
  const set = useCallback((value: boolean) => {
    try {
      if (value) localStorage.setItem(HINTS_KEY, "1");
      else localStorage.removeItem(HINTS_KEY);
    } catch {}
    window.dispatchEvent(new Event(HINTS_EVENT));
  }, []);
  return [hidden, set];
}

export type KeyHelp = { keys: string[]; does: string };

// Every list's keys; a list adds or leaves out what it has
export const LIST_KEYS: KeyHelp[] = [
  { keys: ["↑", "↓"], does: "Move up and down the list" },
  { keys: ["Enter"], does: "Open the highlighted job" },
  { keys: ["←", "→"], does: "Previous / next job, while one is open" },
  { keys: ["Esc"], does: "Close it, back to the list" },
  { keys: ["Space"], does: "Tick or untick it (for publishing or discarding many)" },
  { keys: ["D"], does: "Discard, then 1–6 for the reason (Enter takes the suggested one)" },
  { keys: ["U"], does: "Undo the last discard" },
  { keys: ["Shift", "P"], does: "Publish on the website (needs Shift, so a slip can't do it)" },
  { keys: ["Alt", "↑"], does: "In Custom order: move the highlighted row up (Alt+↓ down)" },
  { keys: ["/"], does: "Search" },
  { keys: ["?"], does: "Show this card" },
];

export type Hint = { keys: string[]; label: string };

// The hints shown under a list (each list shows the keys it has)
export const JOB_LIST_HINTS: Hint[] = [
  { keys: ["↑", "↓"], label: "move" },
  { keys: ["Enter"], label: "open" },
  { keys: ["Space"], label: "tick" },
  { keys: ["D"], label: "discard" },
  { keys: ["U"], label: "undo" },
  { keys: ["Shift", "P"], label: "publish" },
];

export function KeyHints({ onShowAll, hints = JOB_LIST_HINTS }: { onShowAll: () => void; hints?: Hint[] }) {
  const [hidden, setHidden] = useHintsHidden();
  if (hidden)
    return (
      <button type="button" className="key-hints-show" onClick={() => setHidden(false)} title="Show the keyboard keys">
        <kbd>?</kbd> Keys
      </button>
    );
  return (
    <div className="key-hints" role="note">
      {hints.map((hint) => (
        <span key={hint.label}>
          {hint.keys.map((key, index) => (
            <span key={key}>
              {index > 0 && key !== "↓" && "+"}
              <kbd>{key}</kbd>
            </span>
          ))}{" "}
          {hint.label}
        </span>
      ))}
      <button type="button" className="link-btn" onClick={onShowAll}>
        <kbd>?</kbd> all keys
      </button>
      <button type="button" className="link-btn key-hints-hide" onClick={() => setHidden(true)}>
        Hide
      </button>
    </div>
  );
}

export function KeysCard({
  open,
  onClose,
  keys = LIST_KEYS,
}: {
  open: boolean;
  onClose: () => void;
  keys?: KeyHelp[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  return (
    <dialog ref={dialog} className="admin-dialog keys-card" onClose={onClose} aria-labelledby="keys-card-title">
      <div className="keys-card-head">
        <h2 id="keys-card-title">Keyboard keys</h2>
        <button type="button" className="icon-btn" onClick={onClose} title="Close (Esc)">
          <Icon name="x" />
        </button>
      </div>
      <dl>
        {keys.map((item) => (
          <div key={item.does}>
            <dt>
              {item.keys.map((key, index) => (
                <span key={key}>
                  {index > 0 && (key === "↓" || key === "→" ? " " : "+")}
                  <kbd>{key}</kbd>
                </span>
              ))}
            </dt>
            <dd>{item.does}</dd>
          </div>
        ))}
      </dl>
    </dialog>
  );
}
