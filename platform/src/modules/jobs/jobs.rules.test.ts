import { describe, expect, it } from "vitest";
import {
  addDays,
  applyDeadlineLine,
  closingDay,
  companyInitials,
  daysUntil,
  deadlineLabel,
  displayStatus,
  jobRunway,
  postedLabel,
  slugify,
  todayInNairobi,
  uniqueSlug,
} from "./jobs.rules";

const today = "2026-10-12";

describe("todayInNairobi", () => {
  it("uses Kenyan time, not the server's", () => {
    // 22:30 UTC on the 11th is already 01:30 on the 12th in Nairobi (UTC+3)
    expect(todayInNairobi(new Date("2026-10-11T22:30:00Z"))).toBe("2026-10-12");
  });
});

describe("daysUntil", () => {
  it("counts calendar days", () => {
    expect(daysUntil("2026-10-15", today)).toBe(3);
    expect(daysUntil("2026-10-11", today)).toBe(-1);
  });
});

describe("displayStatus", () => {
  it("shows drafts as drafts, whatever the deadline", () => {
    expect(displayStatus({ status: "DRAFT", deadline: "2026-01-01" }, today)).toBe("draft");
  });

  it("expires published jobs after their deadline, but not on the day itself", () => {
    expect(displayStatus({ status: "PUBLISHED", deadline: "2026-10-11" }, today)).toBe("expired");
    expect(displayStatus({ status: "PUBLISHED", deadline: today }, today)).toBe("published");
    expect(displayStatus({ status: "PUBLISHED", deadline: null }, today)).toBe("published");
  });
});

describe("deadlineLabel", () => {
  it("warns when a job closes soon", () => {
    expect(deadlineLabel(today, today)).toEqual({ text: "Closes today", tone: "urgent" });
    expect(deadlineLabel("2026-10-13", today)).toEqual({ text: "Closes tomorrow", tone: "urgent" });
    expect(deadlineLabel("2026-10-15", today)).toEqual({ text: "Closes in 3 days", tone: "urgent" });
  });

  it("shows the date otherwise", () => {
    expect(deadlineLabel("2026-11-01", today)).toEqual({ text: "Closes 1 Nov 2026", tone: "" });
    expect(deadlineLabel("2026-10-01", today)).toEqual({ text: "Closed 1 Oct 2026", tone: "closed" });
    expect(deadlineLabel(null, today).text).toBe("Open until filled");
  });
});

describe("postedLabel", () => {
  it("reads naturally", () => {
    expect(postedLabel(today, today)).toBe("Today");
    expect(postedLabel("2026-10-11", today)).toBe("Yesterday");
    expect(postedLabel("2026-10-02", today)).toBe("10 days ago");
  });
});

describe("slugify / uniqueSlug", () => {
  it("makes readable addresses", () => {
    expect(slugify("I.T Specialist", "Kilimall")).toBe("i-t-specialist-kilimall");
    expect(slugify("  ", "")).toBe("job");
  });

  it("never reuses an address", () => {
    expect(uniqueSlug("nurse-avenue", new Set())).toBe("nurse-avenue");
    expect(uniqueSlug("nurse-avenue", new Set(["nurse-avenue", "nurse-avenue-2"]))).toBe("nurse-avenue-3");
  });
});

describe("companyInitials", () => {
  it("takes the first two words", () => {
    expect(companyInitials("Kenya Power & Lighting")).toBe("KP");
    expect(companyInitials("")).toBe("?");
  });
});

describe("jobRunway", () => {
  it("has no runway for jobs open until filled", () => {
    expect(jobRunway(null, "2026-10-01", today)).toEqual({ open: true });
  });
  it("shows how much of the time to the deadline has gone", () => {
    // Posted 2 Oct, closes 22 Oct, today 12 Oct: half the time has gone
    expect(jobRunway("2026-10-22", "2026-10-02", today)).toEqual({
      open: false,
      usedPct: 50,
      soon: false,
      closed: false,
    });
  });
  it("flags the last three days as soon", () => {
    expect(jobRunway("2026-10-15", "2026-10-01", today)).toMatchObject({ soon: true, closed: false });
    expect(jobRunway("2026-10-12", "2026-10-01", today)).toMatchObject({ soon: true, usedPct: 100 });
  });
  it("never draws an empty bar for a job posted today, and marks closed jobs", () => {
    expect(jobRunway("2026-11-12", today, today)).toMatchObject({ usedPct: 6 });
    expect(jobRunway("2026-10-10", "2026-10-01", today)).toMatchObject({ closed: true, soon: false });
  });
});

describe("closingDay: jobs open until filled close by themselves", () => {
  it("keeps the employer's deadline", () => {
    expect(closingDay("2026-11-01", "2026-10-01")).toBe("2026-11-01");
  });
  it("closes 30 days after posting when there's no deadline", () => {
    expect(closingDay(null, "2026-10-15")).toBe("2026-11-14");
    expect(addDays("2026-12-20", 30)).toBe("2027-01-19");
  });
  it("counts from 'Keep open' when it's later than posting", () => {
    expect(closingDay(null, "2026-10-01", "2026-10-25")).toBe("2026-11-24");
    expect(closingDay(null, "2026-10-01", "2026-09-01")).toBe("2026-10-31");
  });
  it("a 48-day-old job with no deadline shows as expired", () => {
    const deadline = closingDay(null, "2026-08-25");
    expect(displayStatus({ status: "PUBLISHED", deadline }, today)).toBe("expired");
  });
});

describe("applyDeadlineLine", () => {
  it("says open until filled, with the day it comes off the board", () => {
    expect(applyDeadlineLine("2026-10-20", today, true)).toBe(
      "Open until filled. Apply early: it comes off the board on 20 Oct 2026 (8 days left).",
    );
    expect(applyDeadlineLine("2026-10-20", today)).toBe("Deadline: 20 Oct 2026 (8 days left)");
  });
});
