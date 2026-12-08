import { useEffect, useState } from "react";
import { TRENDING_FALLBACK, trendingList } from "./trending.js";

const FALLBACK = { source: "curated", topics: trendingList(TRENDING_FALLBACK) };

// One request per page load, shared by every list on the page.
let pending = null;
function loadTrending() {
  pending ??= fetch("/api/v1/learn/trending", { headers: { Accept: "application/json" } })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      const topics = trendingList(data?.topics ?? []);
      // Too few live entries (a quiet week) would look broken; top up from the fallback.
      return topics.length ? { source: data.source, topics: trendingList([...topics, ...TRENDING_FALLBACK]) } : FALLBACK;
    })
    .catch(() => FALLBACK);
  return pending;
}

export function useTrending() {
  const [trending, setTrending] = useState(FALLBACK);
  useEffect(() => {
    let cancelled = false;
    loadTrending().then((result) => { if (!cancelled) setTrending(result); });
    return () => { cancelled = true; };
  }, []);
  return trending;
}
