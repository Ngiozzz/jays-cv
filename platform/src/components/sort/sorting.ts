// Sorting lists the same way everywhere (like a music app's playlists): pick what to sort by, pick it
// again to reverse it, and the list remembers. In admin, "Custom order" lets you drag rows into your
// own order (kept in this browser, for you only). Pure, so it can be tested.

export type SortDir = "asc" | "desc";

export type SortOption = {
  key: string;
  label: string;
  // How each direction reads: "A–Z" / "Z–A", "Oldest first" / "Newest first"
  asc: string;
  desc: string;
  // The direction it starts in when picked
  first: SortDir;
};

export type SortState = { key: string; dir: SortDir };

export const CUSTOM = "custom";

export type SortValue = string | number | null | undefined;

// Common options, so the same thing is called the same everywhere
export const byText = (key: string, label: string): SortOption => ({
  key,
  label,
  asc: "A–Z",
  desc: "Z–A",
  first: "asc",
});
export const byNewest = (key: string, label: string): SortOption => ({
  key,
  label,
  asc: "Oldest first",
  desc: "Newest first",
  first: "desc",
});
export const bySoonest = (key: string, label: string): SortOption => ({
  key,
  label,
  asc: "Soonest first",
  desc: "Latest first",
  first: "asc",
});
export const byMost = (key: string, label: string): SortOption => ({
  key,
  label,
  asc: "Fewest first",
  desc: "Most first",
  first: "desc",
});

// Picking an option: the same one again reverses it; another starts in its usual direction
export function choose(current: SortState, option: SortOption | typeof CUSTOM): SortState {
  if (option === CUSTOM) return { key: CUSTOM, dir: "asc" };
  if (current.key === option.key) return { key: option.key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key: option.key, dir: option.first };
}

// "Title (A–Z)"
export function describe(state: SortState, options: SortOption[]): string {
  if (state.key === CUSTOM) return "Custom order";
  const option = options.find((each) => each.key === state.key);
  return option ? `${option.label} (${state.dir === "asc" ? option.asc : option.desc})` : "";
}

// A stored choice, if it still makes sense for this list
export function readState(raw: string | null, options: SortOption[], custom: boolean): SortState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<SortState>;
    const dir = value.dir === "desc" ? "desc" : "asc";
    if (value.key === CUSTOM) return custom ? { key: CUSTOM, dir: "asc" } : null;
    return options.some((option) => option.key === value.key) ? { key: value.key!, dir } : null;
  } catch {
    return null;
  }
}

const compare = (a: SortValue, b: SortValue): number => {
  const emptyA = a === null || a === undefined || a === "";
  const emptyB = b === null || b === undefined || b === "";
  if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en", { numeric: true, sensitivity: "base" });
};

// The list in the chosen order. Empty values always go last, whichever way round.
// Ties keep the list's own order.
export function sortItems<T>(
  items: T[],
  state: SortState,
  valueOf: (item: T, key: string) => SortValue,
  custom?: { ids: string[]; idOf: (item: T) => string },
): T[] {
  if (state.key === CUSTOM) return custom ? inCustomOrder(items, custom.ids, custom.idOf) : items;
  const sign = state.dir === "asc" ? 1 : -1;
  return items
    .map((item, index) => ({ item, index, value: valueOf(item, state.key) }))
    .sort((a, b) => {
      const emptyA = a.value === null || a.value === undefined || a.value === "";
      const emptyB = b.value === null || b.value === undefined || b.value === "";
      if (emptyA !== emptyB) return emptyA ? 1 : -1;
      return compare(a.value, b.value) * sign || a.index - b.index;
    })
    .map(({ item }) => item);
}

// Your own order: items you've placed first, in your order; anything new after them, as it came
export function inCustomOrder<T>(items: T[], ids: string[], idOf: (item: T) => string): T[] {
  const place = new Map(ids.map((id, index) => [id, index]));
  const placed = items.filter((item) => place.has(idOf(item)));
  const rest = items.filter((item) => !place.has(idOf(item)));
  return [...placed.sort((a, b) => place.get(idOf(a))! - place.get(idOf(b))!), ...rest];
}

// Moving one item to a new place in the list as shown; returns the new custom order (every id shown)
export function moveTo(shownIds: string[], id: string, toIndex: number): string[] {
  const from = shownIds.indexOf(id);
  if (from < 0) return shownIds;
  const next = shownIds.filter((each) => each !== id);
  next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, id);
  return next;
}
