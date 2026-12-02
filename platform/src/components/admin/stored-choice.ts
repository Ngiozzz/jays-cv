"use client";

import { useCallback, useSyncExternalStore } from "react";

// A small choice the browser remembers for next time (a section folded, calendar or list). Pages
// render the fallback on the server and switch to the remembered choice once they're in the browser.

const CHANGED = "jaycvs:choice";
const subscribe = (changed: () => void) => {
  window.addEventListener("storage", changed);
  window.addEventListener(CHANGED, changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(CHANGED, changed);
  };
};
const load = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export function useStoredChoice<T extends string>(
  key: string,
  choices: readonly T[],
  fallback: T,
): [T, (next: T) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => load(`jaycvs:${key}`),
    () => null,
  );
  const value = choices.find((choice) => choice === raw) ?? fallback;
  const set = useCallback(
    (next: T) => {
      try {
        localStorage.setItem(`jaycvs:${key}`, next);
      } catch {}
      window.dispatchEvent(new Event(CHANGED));
    },
    [key],
  );
  return [value, set];
}
