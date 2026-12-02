import { describe, expect, it } from "vitest";
import { countdown, IDLE_MS, idleState, WARN_MS } from "./idle";

describe("idleState", () => {
  const start = 1_000_000;
  it("is active while there's time left", () => {
    expect(idleState(start, start + 1000)).toEqual({ kind: "active" });
  });
  it("warns in the last two minutes", () => {
    expect(idleState(start, start + IDLE_MS - WARN_MS + 1000)).toEqual({ kind: "warn", leftMs: WARN_MS - 1000 });
  });
  it("signs out once the time is up, however long ago", () => {
    expect(idleState(start, start + IDLE_MS)).toEqual({ kind: "out" });
    expect(idleState(start, start + 6 * 60 * 60_000)).toEqual({ kind: "out" });
  });
});

describe("countdown", () => {
  it("shows minutes and seconds", () => {
    expect(countdown(119_000)).toBe("1:59");
    expect(countdown(4_200)).toBe("0:05");
    expect(countdown(-10)).toBe("0:00");
  });
});
