"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { useStoredChoice } from "./stored-choice";

const STATES = ["open", "folded"] as const;

// A panel whose header folds it away and opens it again; the browser remembers which
export function Foldable(props: { id: string; storeKey: string; head: ReactNode; children: ReactNode }) {
  const [state, setState] = useStoredChoice(`fold:${props.storeKey}`, STATES, "open");
  const open = state === "open";
  return (
    <details
      id={props.id}
      className="panel fold"
      open={open}
      onToggle={(event) => {
        const nowOpen = event.currentTarget.open;
        if (nowOpen !== open) setState(nowOpen ? "open" : "folded");
      }}
    >
      <summary className="fold-head">
        {props.head}
        <span className="fold-chev" aria-hidden="true">
          <Icon name="chevron-down" size={18} />
        </span>
      </summary>
      {props.children}
    </details>
  );
}

// Opens a folded panel (used by links that lead into it)
export function unfold(storeKey: string) {
  try {
    localStorage.setItem(`jaycvs:fold:${storeKey}`, "open");
  } catch {}
  window.dispatchEvent(new Event("jaycvs:choice"));
}
