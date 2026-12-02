import { describe, expect, it } from "vitest";
import {
  byNewest,
  byText,
  choose,
  CUSTOM,
  describe as label,
  inCustomOrder,
  moveTo,
  readState,
  sortItems,
} from "./sorting";

const options = [byText("title", "Job title"), byNewest("posted", "Date posted")];
const jobs = [
  { id: "a", title: "Zoologist", posted: "2026-11-01" },
  { id: "b", title: "accountant", posted: "2026-12-01" },
  { id: "c", title: "Baker", posted: null },
];
const valueOf = (job: (typeof jobs)[number], key: string) => (key === "title" ? job.title : job.posted);

describe("sorting like a playlist", () => {
  it("picks an option in its usual direction, and reverses it when picked again", () => {
    const start = { key: "posted", dir: "desc" as const };
    const title = choose(start, options[0]);
    expect(title).toEqual({ key: "title", dir: "asc" });
    expect(choose(title, options[0])).toEqual({ key: "title", dir: "desc" });
    expect(choose(title, CUSTOM)).toEqual({ key: CUSTOM, dir: "asc" });
    expect(label(title, options)).toBe("Job title (A–Z)");
    expect(label({ key: "posted", dir: "desc" }, options)).toBe("Date posted (Newest first)");
  });

  it("sorts A–Z ignoring case, and keeps empty values last both ways", () => {
    expect(sortItems(jobs, { key: "title", dir: "asc" }, valueOf).map((job) => job.id)).toEqual(["b", "c", "a"]);
    expect(sortItems(jobs, { key: "title", dir: "desc" }, valueOf).map((job) => job.id)).toEqual(["a", "c", "b"]);
    expect(sortItems(jobs, { key: "posted", dir: "desc" }, valueOf).map((job) => job.id)).toEqual(["b", "a", "c"]);
    expect(sortItems(jobs, { key: "posted", dir: "asc" }, valueOf).map((job) => job.id)).toEqual(["a", "b", "c"]);
  });

  it("keeps your own order, with new items after it", () => {
    const idOf = (job: (typeof jobs)[number]) => job.id;
    expect(inCustomOrder(jobs, ["c", "a"], idOf).map(idOf)).toEqual(["c", "a", "b"]);
    expect(sortItems(jobs, { key: CUSTOM, dir: "asc" }, valueOf, { ids: ["b", "a"], idOf }).map(idOf)).toEqual([
      "b",
      "a",
      "c",
    ]);
  });

  it("moves a row to a new place", () => {
    expect(moveTo(["a", "b", "c", "d"], "d", 0)).toEqual(["d", "a", "b", "c"]);
    expect(moveTo(["a", "b", "c"], "a", 1)).toEqual(["b", "a", "c"]);
    expect(moveTo(["a", "b", "c"], "c", 9)).toEqual(["a", "b", "c"]);
  });

  it("only trusts a remembered choice that still fits the list", () => {
    expect(readState('{"key":"title","dir":"desc"}', options, false)).toEqual({ key: "title", dir: "desc" });
    expect(readState('{"key":"gone","dir":"asc"}', options, false)).toBeNull();
    expect(readState('{"key":"custom"}', options, false)).toBeNull();
    expect(readState('{"key":"custom"}', options, true)).toEqual({ key: CUSTOM, dir: "asc" });
    expect(readState("not json", options, true)).toBeNull();
  });
});
