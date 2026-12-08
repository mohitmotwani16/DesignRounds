import express from "express";
import { TRENDING_FALLBACK, TRENDING_SIZE, trendingList } from "../../src/learn/trending.js";
import { route } from "../http.js";

// The handbook guides most read this week, for "Trending this week" lists (src/learn/useTrending.js).
//
// Counted from PostHog's page views with a read-only personal API key (scope: query:read,
// limited to this project). Without the key, or if PostHog is slow or down, the curated
// fallback is served, so the lists never break. Counts never leave the server: the page
// only needs the order and whether a guide is rising.
//
// Readers are counted as sessions, so one person reloading a page counts once. Admin
// sessions and other hosts (a production build previewed on localhost, preview
// deployments) are left out, so our own reading doesn't make a guide "trend".

const KEY = process.env.POSTHOG_PERSONAL_API_KEY;
const PROJECT = process.env.POSTHOG_PROJECT_ID;
const HOST = (process.env.POSTHOG_API_HOST || "https://us.posthog.com").replace(/\/$/, "");
const FRESH_MS = 60 * 60 * 1000; // one PostHog query an hour at most, however busy the site
const RETRY_MS = 5 * 60 * 1000; // after a failure, serve the fallback for a while before asking again
const TIMEOUT_MS = 8000;
const MIN_READERS = 2; // one curious visitor isn't a trend

// Sessions per guide this week and the week before. A guide is "rising" when it has at
// least twice last week's readers (and enough readers for that to mean something).
export const TRENDING_QUERY = `
  select
    replaceRegexpOne(properties.$pathname, '^/learn/', '') as slug,
    uniqIf($session_id, timestamp > now() - interval 7 day) as this_week,
    uniqIf($session_id, timestamp <= now() - interval 7 day) as last_week
  from events
  where event = '$pageview'
    and timestamp > now() - interval 14 day
    and properties.environment = 'production'
    and properties.$host in ('designrounds.in', 'www.designrounds.in')
    and properties.$pathname like '/learn/%'
    and $session_id not in (
      select $session_id from events
      where timestamp > now() - interval 14 day
        and (person.properties.admin = true or properties.$pathname like '/admin%')
    )
  group by slug
  order by this_week desc
  limit 60
`;

export function rankTrending(rows) {
  const entries = rows
    .map(([slug, thisWeek, lastWeek]) => ({ slug: String(slug).replace(/\/$/, ""), thisWeek: Number(thisWeek) || 0, lastWeek: Number(lastWeek) || 0 }))
    .filter((row) => row.thisWeek >= MIN_READERS)
    .map((row) => ({ slug: row.slug, rising: row.thisWeek >= 4 && row.thisWeek >= row.lastWeek * 2 }));
  return trendingList(entries, TRENDING_SIZE);
}

const fallback = () => ({ source: "curated", topics: trendingList(TRENDING_FALLBACK) });

let cached = null; // { value, until }
let inFlight = null;

async function fetchLive() {
  const response = await fetch(`${HOST}/api/projects/${encodeURIComponent(PROJECT)}/query/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query: TRENDING_QUERY } }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`PostHog query failed with ${response.status}`);
  const data = await response.json();
  const topics = rankTrending(data.results ?? []);
  // A quiet week (or a filter gone wrong) shouldn't empty the lists.
  return topics.length >= 3 ? { source: "live", topics } : fallback();
}

export async function getTrending(now = Date.now()) {
  if (!KEY || !PROJECT) return fallback();
  if (cached && cached.until > now) return cached.value;
  inFlight ??= fetchLive()
    .then((value) => { cached = { value, until: Date.now() + FRESH_MS }; return value; })
    .catch((error) => {
      console.warn("[trending] PostHog unavailable, serving the fallback:", error.message);
      const value = cached?.value ?? fallback();
      cached = { value, until: Date.now() + RETRY_MS };
      return value;
    })
    .finally(() => { inFlight = null; });
  return inFlight;
}

export const trendingRouter = express.Router();

trendingRouter.get("/learn/trending", route(async (_req, res) => {
  const trending = await getTrending();
  // The CDN serves one copy for everyone and refreshes it in the background.
  res.set("Cache-Control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
  res.json(trending);
}));
