import { describe, expect, it } from "vitest";
import { feedAdvertText, feedFor, openToKenya, parseFeed, recentEnough } from "./feeds";

describe("feedFor: careers pages that have an official job feed", () => {
  it("recognises the hiring systems", () => {
    expect(feedFor("https://job-boards.greenhouse.io/oneacrefund")).toMatchObject({
      system: "greenhouse",
      apiUrl: "https://boards-api.greenhouse.io/v1/boards/oneacrefund/jobs?content=true",
    });
    expect(feedFor("https://boards.greenhouse.io/moniepoint/jobs/123")?.company).toBe("moniepoint");
    expect(feedFor("https://jobs.lever.co/apolloagriculture")?.apiUrl).toBe(
      "https://api.lever.co/v0/postings/apolloagriculture?mode=json",
    );
    expect(feedFor("https://jobs.ashbyhq.com/m-kopa")?.apiUrl).toBe(
      "https://api.ashbyhq.com/posting-api/job-board/m-kopa",
    );
    expect(feedFor("https://turaco.breezy.hr/")?.apiUrl).toBe("https://turaco.breezy.hr/json");
    expect(feedFor("https://apply.workable.com/cloudfactory/")?.system).toBe("workable");
  });
  it("leaves ordinary pages alone", () => {
    expect(feedFor("https://www.kra.go.ke/careers")).toBeNull();
    expect(feedFor("https://careers.smartrecruiters.com/Ajua")).toBeNull();
    expect(feedFor("not a url")).toBeNull();
  });
});

describe("parseFeed", () => {
  it("reads Greenhouse, unescaping its HTML", () => {
    const [job] = parseFeed("greenhouse", {
      jobs: [
        {
          absolute_url: "https://job-boards.greenhouse.io/x/jobs/1",
          title: "Data Analyst",
          location: { name: "Nairobi, Kenya" },
          first_published: "2026-11-20T08:00:00-05:00",
          updated_at: "2026-11-28T08:00:00-05:00",
          content: "&lt;p&gt;Analyse &amp;amp; report&lt;/p&gt;",
        },
      ],
    });
    expect(job).toMatchObject({ title: "Data Analyst", location: "Nairobi, Kenya", posted: "2026-11-20" });
    expect(job.text).toContain("Analyse & report");
  });
  it("reads Lever, Ashby and Breezy", () => {
    const [lever] = parseFeed("lever", [
      {
        hostedUrl: "https://jobs.lever.co/a/1",
        applyUrl: "https://jobs.lever.co/a/1/apply",
        text: "Finance Manager",
        categories: { location: "Nairobi", allLocations: ["Nairobi"] },
        workplaceType: "hybrid",
        createdAt: Date.parse("2026-11-25T10:00:00Z"),
        descriptionPlain: "Lead finance.",
        lists: [{ text: "Requirements", content: "<li>CPA</li>" }],
      },
    ]);
    expect(lever).toMatchObject({
      title: "Finance Manager",
      posted: "2026-11-25",
      applyUrl: "https://jobs.lever.co/a/1/apply",
    });
    expect(lever.text).toContain("Requirements\n• CPA");

    const ashby = parseFeed("ashby", {
      jobs: [
        {
          title: "Backend Engineer",
          location: "Nairobi",
          secondaryLocations: [{ location: "Lagos" }],
          isRemote: true,
          publishedAt: "2026-11-30T00:00:00Z",
          jobUrl: "https://jobs.ashbyhq.com/m/1",
          applyUrl: "https://jobs.ashbyhq.com/m/1/application",
          descriptionPlain: "Build things.",
        },
        { title: "Hidden", isListed: false, jobUrl: "https://jobs.ashbyhq.com/m/2" },
      ],
    });
    expect(ashby).toHaveLength(1);
    expect(ashby[0]).toMatchObject({ location: "Nairobi; Lagos", remote: true, posted: "2026-11-30" });

    const [breezy] = parseFeed("breezy", [
      {
        name: "Actuarial Associate",
        url: "https://t.breezy.hr/p/1",
        location: { name: "Nairobi, KE", country: { name: "Kenya" } },
      },
    ]);
    expect(breezy).toMatchObject({ title: "Actuarial Associate", text: "", posted: null });
  });
  it("copes with odd answers", () => {
    expect(parseFeed("greenhouse", null)).toEqual([]);
    expect(parseFeed("lever", { error: "x" })).toEqual([]);
  });
});

describe("only jobs a Kenyan job seeker can apply for", () => {
  it("keeps Kenya, and remote work open to Africa, EMEA or the world", () => {
    expect(openToKenya({ location: "Nairobi, Kenya", remote: false })).toBe(true);
    expect(openToKenya({ location: "Remote, Kenya", remote: true })).toBe(true);
    expect(openToKenya({ location: "Home based - EMEA", remote: true })).toBe(true);
    expect(openToKenya({ location: "Remote, US", remote: true })).toBe(false);
    expect(openToKenya({ location: "Lagos, Nigeria", remote: false })).toBe(false);
    expect(openToKenya({ location: "Africa", remote: false })).toBe(false);
  });
  it("keeps jobs posted lately", () => {
    expect(recentEnough({ posted: "2026-11-20" }, "2026-12-02", 30)).toBe(true);
    expect(recentEnough({ posted: "2026-10-01" }, "2026-12-02", 30)).toBe(false);
    expect(recentEnough({ posted: null }, "2026-12-02", 30)).toBe(true);
  });
  it("writes the advert with the facts and how to apply", () => {
    const text = feedAdvertText(
      {
        url: "u",
        title: "Data Analyst",
        location: "Nairobi",
        remote: false,
        posted: "2026-11-20",
        text: "Analyse data.",
        applyUrl: "https://apply.example/1",
      },
      "M-KOPA",
    );
    expect(text).toContain("Employer: M-KOPA");
    expect(text).toContain("Posted: 2026-11-20");
    expect(text).toContain("How to apply: apply on M-KOPA's hiring page: https://apply.example/1");
  });
});
