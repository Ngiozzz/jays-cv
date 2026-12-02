"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { KeyHints, KeysCard, LIST_KEYS, useKeepInView, useListKeys, type Hint } from "@/components/admin/keys/ListKeys";
import { DragHandle, SortMenu, useCustomOrder, useRowDrag, useSortState } from "./SortMenu";
import { CUSTOM, sortItems, type SortOption, type SortState, type SortValue } from "./sorting";

// A sortable admin table whose rows are drawn on the server: the page gives each row's cells and the
// values it sorts by; this puts them in the chosen order, with the Sort button, the keys and dragging.

type Ctx = {
  listId: string;
  options: SortOption[];
  state: SortState;
  setState: (next: SortState) => void;
  custom: boolean;
  keysOpen: boolean;
  setKeysOpen: (open: boolean) => void;
};
const SortCtx = createContext<Ctx | null>(null);
const useSort = () => {
  const ctx = useContext(SortCtx);
  if (!ctx) throw new Error("Inside a SortableList only");
  return ctx;
};

export function SortableList(props: {
  listId: string;
  options: SortOption[];
  fallback: SortState;
  custom?: boolean;
  children: ReactNode;
}) {
  const custom = props.custom ?? true;
  const [state, setState] = useSortState(props.listId, props.options, props.fallback, custom);
  const [keysOpen, setKeysOpen] = useState(false);
  const value = useMemo(
    () => ({ listId: props.listId, options: props.options, state, setState, custom, keysOpen, setKeysOpen }),
    [props.listId, props.options, state, setState, custom, keysOpen],
  );
  return <SortCtx.Provider value={value}>{props.children}</SortCtx.Provider>;
}

export function SortControl() {
  const { options, state, setState, custom } = useSort();
  return <SortMenu options={options} value={state} onChange={setState} custom={custom} />;
}

// The drag column's header, only in custom order
export function DragHeader() {
  const { state } = useSort();
  return state.key === CUSTOM ? (
    <th className="col-drag">
      <span className="sr-only">Move</span>
    </th>
  ) : null;
}

export type SortedRow = { id: string; values: Record<string, SortValue>; cells: ReactNode };

const SERVER_HINTS: Hint[] = [
  { keys: ["↑", "↓"], label: "move" },
  { keys: ["Enter"], label: "open" },
];

// openOnClick: a click anywhere on a row (not on its buttons or links) opens it, like its first link
export function SortedRows({ rows, openOnClick = false }: { rows: SortedRow[]; openOnClick?: boolean }) {
  const { listId, state, setKeysOpen } = useSort();
  const [order, setOrder] = useCustomOrder(listId);
  const [active, setActive] = useState(-1);
  const isCustom = state.key === CUSTOM;
  const sorted = useMemo(
    () => sortItems(rows, state, (row, key) => row.values[key], { ids: order, idOf: (row) => row.id }),
    [rows, state, order],
  );
  const shownIds = sorted.map((row) => row.id);
  const { rowProps, move } = useRowDrag(isCustom, shownIds, setOrder);

  useListKeys({
    count: sorted.length,
    active,
    setActive,
    // Enter opens the row's first link
    onOpen: (index) =>
      document.querySelectorAll<HTMLElement>("[data-key-row]")[index]?.querySelector<HTMLElement>("a[href]")?.click(),
    onMove: isCustom ? (index, by) => move(sorted[index].id, by) : undefined,
    onHelp: () => setKeysOpen(true),
  });
  useKeepInView(active);

  return (
    <>
      {sorted.map((row, index) => (
        <tr
          key={row.id}
          data-key-row
          className={
            [index === active ? "is-active" : "", openOnClick ? "is-openable" : ""].join(" ").trim() || undefined
          }
          onClick={(event) => {
            setActive(index);
            if (!openOnClick) return;
            const target = event.target as Element;
            if (target.closest("a, button, input, select, textarea, label, summary, details, form")) return;
            event.currentTarget.querySelector<HTMLElement>("a[href]")?.click();
          }}
          {...rowProps(row.id)}
        >
          {isCustom && (
            <td className="col-drag">
              <DragHandle />
            </td>
          )}
          {row.cells}
        </tr>
      ))}
    </>
  );
}

// Under the table: the keys this list has, and the card of them all
export function SortHints() {
  const { state, keysOpen, setKeysOpen } = useSort();
  return (
    <>
      <KeyHints
        onShowAll={() => setKeysOpen(true)}
        hints={
          state.key === CUSTOM
            ? [...SERVER_HINTS, { keys: ["Alt", "↑"], label: "move row up (Alt+↓ down)" }]
            : SERVER_HINTS
        }
      />
      <KeysCard
        open={keysOpen}
        onClose={() => setKeysOpen(false)}
        keys={LIST_KEYS.filter((item) => ["↑", "Enter", "Esc", "Alt", "?"].includes(item.keys[0]))}
      />
    </>
  );
}
