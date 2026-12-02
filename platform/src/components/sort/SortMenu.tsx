"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/icons/Icon";
import { choose, CUSTOM, describe, moveTo, readState, type SortOption, type SortState } from "./sorting";

// The Sort button every list shares, and the browser memory behind it (each list remembers its own
// order: the choice, and in admin your custom order)

const CHANGED = "jaycvs:sort";
const subscribe = (changed: () => void) => {
  window.addEventListener("storage", changed);
  window.addEventListener(CHANGED, changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(CHANGED, changed);
  };
};
const save = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
};
const load = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export function useSortState(
  listId: string,
  options: SortOption[],
  fallback: SortState,
  custom = false,
): [SortState, (next: SortState) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => load(`jaycvs:sort:${listId}`),
    () => null,
  );
  const state = readState(raw, options, custom) ?? fallback;
  const set = useCallback((next: SortState) => save(`jaycvs:sort:${listId}`, JSON.stringify(next)), [listId]);
  return [state, set];
}

const EMPTY = "[]";

// Your own order of a list (admin only), as ids
export function useCustomOrder(listId: string): [string[], (ids: string[]) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => load(`jaycvs:order:${listId}`) ?? EMPTY,
    () => EMPTY,
  );
  const ids = useParsedIds(raw);
  const set = useCallback((next: string[]) => save(`jaycvs:order:${listId}`, JSON.stringify(next)), [listId]);
  return [ids, set];
}

// Parsed once per stored value, so the list isn't re-sorted on every render
const parsed = new Map<string, string[]>();
function useParsedIds(raw: string): string[] {
  if (!parsed.has(raw)) {
    let ids: string[] = [];
    try {
      const value: unknown = JSON.parse(raw);
      if (Array.isArray(value)) ids = value.filter((id): id is string => typeof id === "string");
    } catch {}
    parsed.set(raw, ids);
  }
  return parsed.get(raw)!;
}

export function SortMenu(props: {
  options: SortOption[];
  value: SortState;
  onChange: (next: SortState) => void;
  // Offer "Custom order" (admin lists)
  custom?: boolean;
}) {
  const { options, value, onChange, custom = false } = props;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  const pick = (next: SortState) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <div className="sort-menu" ref={box}>
      <button
        type="button"
        className="sort-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Icon name="list" size={16} />
        <span>
          Sort: <b>{describe(value, options)}</b>
        </span>
      </button>
      {open && (
        <div className="sort-pop" id={id} role="menu">
          <p className="sort-pop-head">Sort by · pick again to reverse</p>
          {custom && (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={value.key === CUSTOM}
              className="sort-item"
              onClick={() => pick(choose(value, CUSTOM))}
            >
              <span className="sort-check">{value.key === CUSTOM ? "✓" : ""}</span>
              <span>
                Custom order
                <small>Drag rows (or Alt+↑/↓) into your own order</small>
              </span>
            </button>
          )}
          {options.map((option) => {
            const on = value.key === option.key;
            return (
              <button
                key={option.key}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                className="sort-item"
                onClick={() => pick(choose(value, option))}
              >
                <span className="sort-check">{on ? "✓" : ""}</span>
                <span>
                  {option.label}
                  <small>{on ? (value.dir === "asc" ? option.asc : option.desc) : option[option.first]}</small>
                </span>
                {on && <span className="sort-dir">{value.dir === "asc" ? "↑" : "↓"}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Dragging rows in custom order: each row gets these props; the handle shows where to grab
export function useRowDrag(enabled: boolean, shownIds: string[], setOrder: (ids: string[]) => void) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const rowProps = (id: string) =>
    enabled
      ? {
          draggable: true,
          onDragStart: (event: React.DragEvent) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", id);
            setDragging(id);
          },
          onDragOver: (event: React.DragEvent) => {
            if (!dragging) return;
            event.preventDefault();
            if (over !== id) setOver(id);
          },
          onDrop: (event: React.DragEvent) => {
            event.preventDefault();
            if (dragging && dragging !== id) setOrder(moveTo(shownIds, dragging, shownIds.indexOf(id)));
            setDragging(null);
            setOver(null);
          },
          onDragEnd: () => {
            setDragging(null);
            setOver(null);
          },
          "data-drop": over === id && dragging !== id ? "" : undefined,
          "data-dragging": dragging === id ? "" : undefined,
        }
      : {};
  // Alt+↑/↓ on the highlighted row
  const move = (id: string, by: 1 | -1) => setOrder(moveTo(shownIds, id, shownIds.indexOf(id) + by));
  return { rowProps, move };
}

export function DragHandle() {
  return (
    <span className="drag-handle" title="Drag to move (or Alt+↑/↓)" aria-hidden="true">
      ⋮⋮
    </span>
  );
}
