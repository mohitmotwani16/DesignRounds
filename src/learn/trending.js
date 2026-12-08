import { topicMeta } from "./catalog.js";

// "Trending this week": the handbook guides most read in the last seven days, measured
// from our own analytics (server/modules/trending.js). Shown on the Learn hub, at the end
// of every guide and on the home page, so a reader who came for one guide finds the
// next one people like them are reading.
//
// Until live numbers arrive, and whenever they can't be fetched, the list falls back to
// the guides that have drawn the most readers since launch (PostHog, Oct–Dec 2026).
// The fallback is also what prerendered HTML contains, so crawlers always see real links.

export const TRENDING_SIZE = 8;

export const TRENDING_FALLBACK = [
  "genai-system-design-interview-questions",
  "data-engineering-roadmap",
  "system-design-roadmap",
  "data-engineering-system-design-interview",
  "design-rag-chatbot",
  "api-design",
  "ai-engineering-roadmap",
  "slowly-changing-dimensions",
  "ai-engineer-system-design-interview",
  "backend-system-design-roadmap",
];

// Keeps known guides only (a renamed or removed slug never renders), in order, once each.
export function trendingList(entries, size = TRENDING_SIZE) {
  const seen = new Set();
  const list = [];
  for (const entry of entries) {
    const slug = typeof entry === "string" ? entry : entry?.slug;
    if (!slug || seen.has(slug) || !topicMeta(slug)) continue;
    seen.add(slug);
    list.push({ slug, rising: Boolean(entry?.rising) });
    if (list.length === size) break;
  }
  return list;
}
