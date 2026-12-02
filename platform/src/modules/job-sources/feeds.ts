import { htmlToText } from "@/modules/ai/links";

// Company job feeds: many employers (most tech companies) list their jobs on a hiring system
// (Greenhouse, Lever, Ashby, Workable, Breezy), which publishes an official public list of every open
// job, made for sites like ours to show. A job source whose address is such a careers page is read
// from that list instead of the page: exact titles, locations, posting dates and apply links, and
// nothing to guess. Pure (the fetching is done by the caller), so it can be tested.

export type FeedSystem = "greenhouse" | "lever" | "ashby" | "workable" | "breezy";

export type Feed = { system: FeedSystem; company: string; apiUrl: string };

export type FeedJob = {
  url: string;
  title: string;
  location: string;
  remote: boolean;
  // YYYY-MM-DD, or null when the feed doesn't say
  posted: string | null;
  // The advert's text (empty when the feed only lists the job: the page is read instead)
  text: string;
  applyUrl: string;
};

// The careers page address → its feed (null for an ordinary web page)
export function feedFor(address: string): Feed | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const first = url.pathname.split("/").filter(Boolean)[0] ?? "";
  const slug = /^[\w.-]+$/.test(first) ? first : "";
  if ((host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") && slug)
    return {
      system: "greenhouse",
      company: slug,
      apiUrl: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,
    };
  if (host === "boards-api.greenhouse.io") {
    const match = url.pathname.match(/^\/v1\/boards\/([\w.-]+)/);
    if (match)
      return {
        system: "greenhouse",
        company: match[1],
        apiUrl: `https://boards-api.greenhouse.io/v1/boards/${match[1]}/jobs?content=true`,
      };
  }
  if (host === "jobs.lever.co" && slug)
    return { system: "lever", company: slug, apiUrl: `https://api.lever.co/v0/postings/${slug}?mode=json` };
  if (host === "jobs.ashbyhq.com" && slug)
    return { system: "ashby", company: slug, apiUrl: `https://api.ashbyhq.com/posting-api/job-board/${slug}` };
  if (host === "apply.workable.com" && slug)
    return {
      system: "workable",
      company: slug,
      apiUrl: `https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`,
    };
  const breezy = host.match(/^([\w-]+)\.breezy\.hr$/);
  if (breezy) return { system: "breezy", company: breezy[1], apiUrl: `https://${breezy[1]}.breezy.hr/json` };
  return null;
}

type Raw = Record<string, unknown>;
const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const day = (value: unknown): string | null => {
  const time = typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
};
const list = (value: unknown): Raw[] => (Array.isArray(value) ? (value as Raw[]) : []);
// Greenhouse sends its HTML escaped ("&lt;p&gt;"): unescape the markup first
const fromHtml = (html: string) =>
  htmlToText(
    html
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&"),
  );
const joined = (...parts: unknown[]) => parts.flat().map(str).filter(Boolean).join("; ");

// The feed's answer → its jobs
export function parseFeed(system: FeedSystem, body: unknown): FeedJob[] {
  const root = (body ?? {}) as Raw;
  switch (system) {
    case "greenhouse":
      return list(root.jobs).map((job) => ({
        url: str(job.absolute_url),
        title: str(job.title),
        location: str((job.location as Raw | undefined)?.name),
        remote: /remote|home based/i.test(str((job.location as Raw | undefined)?.name)),
        posted: day(job.first_published) ?? day(job.updated_at),
        text: fromHtml(str(job.content)),
        applyUrl: str(job.absolute_url),
      }));
    case "lever":
      return list(body).map((job) => {
        const categories = (job.categories ?? {}) as Raw;
        const sections = list(job.lists).map((section) => `${str(section.text)}\n${fromHtml(str(section.content))}`);
        return {
          url: str(job.hostedUrl),
          title: str(job.text),
          location: joined(categories.location, categories.allLocations),
          remote: str(job.workplaceType) === "remote",
          posted: day(job.createdAt),
          text: [str(job.descriptionPlain), ...sections, str(job.additionalPlain)].filter(Boolean).join("\n\n"),
          applyUrl: str(job.applyUrl) || str(job.hostedUrl),
        };
      });
    case "ashby":
      return list(root.jobs)
        .filter((job) => job.isListed !== false)
        .map((job) => ({
          url: str(job.jobUrl),
          title: str(job.title),
          location: joined(
            job.location,
            list(job.secondaryLocations).map((other) => other.location),
          ),
          remote: job.isRemote === true || str(job.workplaceType) === "Remote",
          posted: day(job.publishedAt),
          text: str(job.descriptionPlain),
          applyUrl: str(job.applyUrl) || str(job.jobUrl),
        }));
    case "workable":
      return list(root.jobs).map((job) => ({
        url: str(job.url) || str(job.shortlink),
        title: str(job.title),
        location: joined(
          job.city,
          job.country,
          list(job.locations).map((place) => joined(place.city, place.country)),
        ),
        remote: job.telecommuting === true,
        posted: day(job.published_on) ?? day(job.created_at),
        text: fromHtml(str(job.description)),
        applyUrl: str(job.application_url) || str(job.url),
      }));
    case "breezy":
      return list(body).map((job) => {
        const place = (job.location ?? {}) as Raw;
        return {
          url: str(job.url),
          title: str(job.name),
          location: joined(place.name, (place.country as Raw | undefined)?.name),
          remote: place.is_remote === true,
          posted: day(job.published_date),
          // Breezy's list has no descriptions: the job's own page is read
          text: "",
          applyUrl: str(job.url),
        };
      });
  }
}

const IN_KENYA = /kenya|nairobi|mombasa|kisumu|nakuru|eldoret|thika/i;
// "Remote" alone usually means remote in one country (often the US): only remote work that names
// Africa, EMEA or the whole world is open to someone in Kenya
const OPEN_TO_KENYA = /africa|emea|worldwide|anywhere|global/i;

// Jobs a Kenyan job seeker can apply for: based in Kenya, or remote and open to Kenya
export function openToKenya(job: Pick<FeedJob, "location" | "remote">): boolean {
  if (IN_KENYA.test(job.location)) return true;
  return job.remote && OPEN_TO_KENYA.test(job.location);
}

// Only jobs posted in the last `days` (a job with no date is kept: the AI check decides)
export function recentEnough(job: Pick<FeedJob, "posted">, today: string, days: number): boolean {
  if (!job.posted) return true;
  return (Date.parse(today) - Date.parse(job.posted)) / 86_400_000 <= days;
}

// The job as one advert for the AI to read, with the facts from the feed stated plainly
export function feedAdvertText(job: FeedJob, company: string): string {
  return [
    `Job title: ${job.title}`,
    `Employer: ${company}`,
    `Location: ${job.location || "Not stated"}${job.remote ? " (remote)" : ""}`,
    job.posted ? `Posted: ${job.posted}` : "",
    "",
    job.text,
    "",
    `How to apply: apply on ${company}'s hiring page: ${job.applyUrl}`,
  ]
    .filter((line, index, lines) => line || lines[index - 1])
    .join("\n")
    .trim();
}
