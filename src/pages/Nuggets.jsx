import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronRight, Dices, LayoutGrid, LoaderCircle, Play } from "lucide-react";
import { DIFFICULTIES, difficultyMeta, difficultyMix, loadNuggetDesign, nuggets, validDifficulty } from "../data/nuggets.js";
import { findPrompt, getTrack, prompts, tracks } from "../data/prompts.js";
import { api } from "../api.js";
import { isPlus, useAuth } from "../auth.jsx";
import { LadderMix, NuggetCard, NuggetParentCard, RoundCardSkeleton, SiteFooter } from "../components/site.jsx";
import { promptIcon, trackIcon } from "../components/ui.jsx";
import { Link, navigate, useRoute } from "../router.js";

function nuggetsHref({ track = "all", parent = "", browse = "", difficulty = "" } = {}) {
  const query = new URLSearchParams();
  if (track && track !== "all") query.set("track", track);
  if (parent) query.set("q", parent);
  if (browse === "drills" || browse === "free") query.set("browse", browse);
  if (difficulty && (parent || browse)) query.set("difficulty", difficulty);
  const qs = query.toString();
  return qs ? `/nuggets?${qs}` : "/nuggets";
}

// The design every drill is played on, drawn small: the canvas's own components at their
// grid positions, with their connections. Boxes are a little wider than on the canvas so
// the labels stay readable at this size. Units are canvas pixels.
const BOX_W = 212;
const BOX_H = 70;
const PAD = 24;
const ROW_GAP_MID = 65; // half the canvas row pitch: the clear lane between two rows

function labelLines(label) {
  if (label.length <= 14) return [label];
  const words = label.split(" ");
  let first = words.shift();
  while (words.length > 1 && `${first} ${words[0]}`.length <= 14) first = `${first} ${words.shift()}`;
  return words.length ? [first, words.join(" ")] : [first];
}

function edgePath([ax, ay], [bx, by]) {
  if (ay === by) {
    // Neighbours in a row meet side to side; farther ones go round through the lane below.
    if (Math.abs(bx - ax) <= 250) return `M${ax} ${ay}H${bx > ax ? bx - BOX_W / 2 : bx + BOX_W / 2}`;
    return `M${ax} ${ay}V${ay + ROW_GAP_MID}H${bx}V${by + BOX_H / 2}`;
  }
  const down = by > ay;
  const end = down ? by - BOX_H / 2 : by + BOX_H / 2;
  if (ax === bx) return `M${ax} ${ay}V${end}`;
  const lane = ay + (down ? ROW_GAP_MID : -ROW_GAP_MID);
  return `M${ax} ${ay}V${lane}H${bx}V${end}`;
}

function DesignDrawing({ diagram, components }) {
  const centres = diagram.nodes.map(([, x, y]) => [x + PAD + BOX_W / 2, y + PAD + BOX_H / 2]);
  const width = Math.max(...diagram.nodes.map(([, x]) => x)) + BOX_W + PAD * 2;
  const height = Math.max(...diagram.nodes.map(([, , y]) => y)) + BOX_H + PAD * 2;
  return (
    <div className="nuggets-design-canvas" role="region" aria-label="Design diagram" tabIndex={0}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ "--w": width }} role="img" aria-label={`The design’s components: ${components.join(", ")}.`}>
        <defs>
          <marker id="nuggets-design-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 1 L9 5 L0 9 z" className="nuggets-design-arrowhead" />
          </marker>
        </defs>
        <g className="nuggets-design-edges">
          {diagram.edges.map(([from, to]) => (
            <path key={`${from}-${to}`} d={edgePath(centres[from], centres[to])} markerEnd="url(#nuggets-design-arrow)" />
          ))}
        </g>
        {diagram.nodes.map(([label], index) => {
          const [cx, cy] = centres[index];
          const lines = labelLines(label);
          return (
            <g key={index} className="nuggets-design-node">
              <rect x={cx - BOX_W / 2} y={cy - BOX_H / 2} width={BOX_W} height={BOX_H} rx="12" />
              <text x={cx} y={cy + 8 - (lines.length - 1) * 14} textAnchor="middle">
                {lines.map((line, i) => <tspan key={i} x={cx} dy={i ? 28 : 0}>{line}</tspan>)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// The design the question's drills share, with what the system must do and how it works.
function NuggetBrief({ prompt, design }) {
  return (
    <section className="nuggets-brief" aria-labelledby="nuggets-brief-title">
      <h3 id="nuggets-brief-title">The design you’ll debug</h3>
      <p className="nuggets-brief-lede">It’s already on the canvas when you start. Each level breaks one part of it: you find what failed and explain the fix.</p>
      <DesignDrawing diagram={design.diagram} components={design.components} />
      <div className="nuggets-brief-notes">
        {prompt.requirements?.length > 0 && (
          <div>
            <h4>What it must do</h4>
            <ul>{prompt.requirements.map((requirement) => <li key={requirement}>{requirement}</li>)}</ul>
          </div>
        )}
        <div>
          <h4>How it works</h4>
          <p>{design.summary}</p>
        </div>
      </div>
    </section>
  );
}

const validTrackId = (id) => (tracks.some((track) => track.id === id) ? id : "all");

function groupByParent(items) {
  const map = new Map();
  for (const item of items) {
    const list = map.get(item.parentPromptId) ?? [];
    list.push(item);
    map.set(item.parentPromptId, list);
  }
  for (const list of map.values()) list.sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
  return map;
}

const LADDER_COPY = {
  easy: "One component, one well-known fix. Start here.",
  medium: "Two parts interact and the fix has a trade-off.",
  hard: "Failures across components, under load or partial failure.",
};

// All / Easy / Medium / Hard, with how many drills each holds in the current view.
function DifficultyFilter({ items, active, hrefFor }) {
  const mix = difficultyMix(items);
  return (
    <nav className="nuggets-difficulty-filter" aria-label="Filter by difficulty">
      <span>Difficulty</span>
      <Link className="nuggets-difficulty-chip" to={hrefFor("")} aria-current={!active ? "true" : undefined}>
        All <small>{items.length}</small>
      </Link>
      {DIFFICULTIES.map(({ id, label }) => (
        <Link key={id} className={`nuggets-difficulty-chip difficulty-${id}`} to={hrefFor(id)} aria-current={active === id ? "true" : undefined}>
          <i aria-hidden="true" />{label} <small>{mix[id]}</small>
        </Link>
      ))}
    </nav>
  );
}

function nuggetAccess(item) {
  return item.access ?? findPrompt(item.parentPromptId)?.access ?? "free";
}

function parentsFromNuggetCatalog(items) {
  const list = [];
  for (const [parentId, drills] of groupByParent(items)) {
    const prompt = findPrompt(parentId);
    if (!prompt) continue;
    list.push({
      id: prompt.id,
      title: prompt.title,
      track: prompt.track,
      access: prompt.access,
      nuggetCount: drills.length,
      mix: difficultyMix(drills),
    });
  }
  list.sort((a, b) => a.title.localeCompare(b.title));
  return list;
}

export default function NuggetsPage({ onLockRound }) {
  const { params } = useRoute();
  const parentFilter = params.get("q") || "";
  const trackFilter = validTrackId(params.get("track") || "all");
  const browseParam = params.get("browse") || "";
  const browseAllDrills = browseParam === "drills" && !parentFilter;
  const browseFreeDrills = browseParam === "free" && !parentFilter;
  const activeBrowse = browseAllDrills ? "drills" : browseFreeDrills ? "free" : "";
  const difficultyFilter = parentFilter || activeBrowse ? validDifficulty(params.get("difficulty") || "") : "";
  const activeTrack = tracks.find((item) => item.id === trackFilter);
  const { status, user, humanCheckRequired, humanLaunch, humanVisible } = useAuth();
  const isPlusUser = isPlus(user);
  const [parents, setParents] = useState([]);
  const [loadingParents, setLoadingParents] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  const signedIn = status === "signed-in";
  const authReady = status !== "loading";
  const needsHuman = signedIn && humanCheckRequired && !humanLaunch;
  const canStart = authReady && signedIn && !needsHuman && !starting;
  const startDisabled = !authReady || (signedIn && !canStart);

  useEffect(() => {
    let cancelled = false;
    api.nuggetParents()
      .then(({ parents: list }) => { if (!cancelled) setParents(list); })
      .catch(() => { if (!cancelled) setParents([]); })
      .finally(() => { if (!cancelled) setLoadingParents(false); });
    return () => { cancelled = true; };
  }, []);

  // Drills in scope before the difficulty filter (the filter chips count these).
  const scoped = useMemo(() => {
    let items = nuggets;
    if (parentFilter) items = items.filter((item) => item.parentPromptId === parentFilter);
    else if (trackFilter !== "all") items = items.filter((item) => item.track === trackFilter);
    if (browseFreeDrills) items = items.filter((item) => nuggetAccess(item) === "free");
    return items;
  }, [parentFilter, trackFilter, browseFreeDrills]);
  const filtered = useMemo(() => (
    difficultyFilter ? scoped.filter((item) => item.difficulty === difficultyFilter) : scoped
  ), [scoped, difficultyFilter]);
  const ladder = useMemo(() => (parentFilter ? groupByParent(scoped).get(parentFilter) ?? [] : []), [parentFilter, scoped]);
  const grouped = useMemo(() => groupByParent(filtered), [filtered]);
  const catalogParents = useMemo(() => parentsFromNuggetCatalog(nuggets), []);
  const parentMeta = parentFilter ? findPrompt(parentFilter) : null;
  const [design, setDesign] = useState(null);
  useEffect(() => {
    let current = true;
    setDesign(null);
    if (parentFilter) loadNuggetDesign(parentFilter).then((value) => { if (current) setDesign(value); });
    return () => { current = false; };
  }, [parentFilter]);
  const resolvedParents = useMemo(() => {
    if (parents.length) return parents;
    if (loadingParents) return [];
    return catalogParents;
  }, [parents, loadingParents, catalogParents]);
  const visibleParents = useMemo(() => (
    trackFilter === "all" ? resolvedParents : resolvedParents.filter((parent) => parent.track === trackFilter)
  ), [resolvedParents, trackFilter]);
  const tabTrack = parentMeta?.track ? validTrackId(parentMeta.track) : trackFilter;
  const showQuestionGrid = !parentFilter && !browseAllDrills && !browseFreeDrills;
  const showDrillGrid = Boolean(parentFilter) || browseAllDrills || browseFreeDrills;
  const showBrowseDrillList = browseAllDrills || browseFreeDrills;
  const showBrowseModes = !parentFilter;

  const start = useCallback(async (body) => {
    if (status === "loading") return;
    if (status !== "signed-in") {
      navigate(`/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    if (needsHuman) {
      setError(humanVisible
        ? "Complete the security check on screen, then try again."
        : "Waiting for a quick security check… If nothing happens in a few seconds, refresh the page.");
      return;
    }
    setStarting(true);
    setError("");
    try {
      const { session } = await api.startNuggetSession(body);
      const dest = `/workspace/${session.id}`;
      if (!user?.onboarded) {
        navigate(`/welcome?next=${encodeURIComponent(dest)}`, { replace: true });
      } else {
        navigate(dest, { replace: true });
      }
    } catch (startError) {
      setError(startError.message || "Could not start this drill.");
    } finally {
      setStarting(false);
    }
  }, [status, needsHuman, humanVisible, user?.onboarded]);

  const startNugget = useCallback((nuggetId) => start({ nuggetId }), [start]);

  const startRandom = useCallback(() => {
    if (parentFilter) {
      start({ parentPromptId: parentFilter, pick: "random_nugget", ...(difficultyFilter ? { difficulty: difficultyFilter } : {}) });
      return;
    }
    if ((trackFilter !== "all" || difficultyFilter) && filtered.length) {
      const pick = filtered[Math.floor(Math.random() * filtered.length)];
      start({ nuggetId: pick.id });
      return;
    }
    start({ pick: "random_nugget" });
  }, [parentFilter, trackFilter, difficultyFilter, filtered, start]);

  const primaryLabel = !authReady
    ? "Loading…"
    : !signedIn
      ? "Sign in to start"
      : starting
        ? "Starting…"
        : "Random nugget";

  const showBreadcrumb = parentFilter || trackFilter !== "all" || showBrowseDrillList;

  let cardIndex = 0;

  return (
    <main className="library nuggets-catalog dot-ground">
      <section className={`lib-hero wrap${parentFilter ? " lib-hero--compact" : ""}`}>
        {showBreadcrumb && (
          <nav className="nuggets-crumb" aria-label="Breadcrumb">
            <Link to="/nuggets">Nuggets</Link>
            {trackFilter !== "all" && activeTrack && (
              <>
                <ChevronRight size={14} aria-hidden="true" />
                <Link to={nuggetsHref({ track: trackFilter, browse: activeBrowse })}>{activeTrack.shortLabel}</Link>
              </>
            )}
            {parentFilter && parentMeta && (
              <>
                <ChevronRight size={14} aria-hidden="true" />
                <span aria-current="page">{parentMeta.title}</span>
              </>
            )}
            {browseFreeDrills && !parentFilter && (
              <>
                <ChevronRight size={14} aria-hidden="true" />
                <span aria-current="page">Free drills</span>
              </>
            )}
            {browseAllDrills && !parentFilter && (
              <>
                <ChevronRight size={14} aria-hidden="true" />
                <span aria-current="page">All drills</span>
              </>
            )}
          </nav>
        )}
        {!parentFilter && (
          <>
            <span className="kicker">Incident drills</span>
            <h1>Short drills when you have five minutes</h1>
            <div className="lib-hero-lede">
              <p className="lib-hero-sub">Every library question comes with its design already drawn and five or six incidents on it, from easy to hard. Find what broke and how you'd fix it, with the same AI interviewer as a full round.</p>
              <div className="lp-hero-actions">
                <button type="button" className="btn lp-btn" disabled={!authReady || (signedIn && !canStart) || !filtered.length} onClick={startRandom}>
                  {starting && <LoaderCircle size={17} className="spin" />}
                  {primaryLabel}
                  {!starting && <ArrowRight size={17} className="nudge" />}
                </button>
                <Link className="lp-text-link" to="/library">Browse design rounds</Link>
              </div>
            </div>
          </>
        )}
        {parentFilter && parentMeta && (
          <p className="lib-hero-lean">One design, a ladder of incidents from easy to hard. Start at level 1 or jump to any level.</p>
        )}
        {needsHuman && (
          <p className="form-hint" role="status">
            {humanVisible ? "Complete the security check to start a drill." : "Finishing a quick security check…"}
          </p>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>

      <div className="lib-tabs-bar">
        <div className="wrap">
          <div className="lib-tabs" role="toolbar" aria-label="Discipline">
            <Link className="lib-tab tone-slate" to={nuggetsHref({ track: "all", browse: activeBrowse })} aria-current={tabTrack === "all" ? "page" : undefined}>
              <i><LayoutGrid size={13} /></i>All
            </Link>
            {tracks.map((item) => {
              const Icon = trackIcon(item.icon);
              return (
                <Link
                  key={item.id}
                  className={`lib-tab tone-${item.color}`}
                  to={nuggetsHref({ track: item.id, browse: activeBrowse })}
                  aria-current={tabTrack === item.id ? "page" : undefined}
                >
                  <i><Icon size={13} /></i>{item.shortLabel}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {showBrowseModes && (
        <div className="nuggets-mode-bar">
          <div className="wrap">
            <div className="nuggets-mode" role="tablist" aria-label="How to browse">
              <Link
                className="nuggets-mode-btn"
                to={nuggetsHref({ track: trackFilter })}
                role="tab"
                aria-selected={!showBrowseDrillList}
              >
                By question
              </Link>
              <Link
                className="nuggets-mode-btn"
                to={nuggetsHref({ track: trackFilter, browse: "free" })}
                role="tab"
                aria-selected={browseFreeDrills}
              >
                Free drills
              </Link>
              <Link
                className="nuggets-mode-btn"
                to={nuggetsHref({ track: trackFilter, browse: "drills" })}
                role="tab"
                aria-selected={browseAllDrills}
              >
                All drills
              </Link>
            </div>
            <p className="nuggets-mode-hint">
              {browseFreeDrills
                ? "Every drill tied to a free library question — no Plus needed."
                : browseAllDrills
                  ? "Every published drill, grouped by parent question."
                  : "Pick a library question first — easiest way to practice related failures."}
            </p>
          </div>
        </div>
      )}

      <div className="wrap lib-body lib-body-solo">
        <section aria-label="Incident drills">
          {!parentFilter && trackFilter !== "all" && activeTrack && showQuestionGrid && (
            <header className="nuggets-section-head">
              <p className="lib-count" aria-live="polite">
                <strong>{activeTrack.shortLabel}</strong> drills · {filtered.length} total
              </p>
              <h2>{activeTrack.shortLabel} questions</h2>
              <p className="nuggets-section-lede">Pick a library question to browse its incident drills.</p>
            </header>
          )}

          {parentFilter && parentMeta && (() => {
            const track = getTrack(parentMeta.track);
            const Icon = promptIcon(parentMeta.icon);
            return (
              <div className={`nuggets-focus tone-${track.color}`}>
                <div className="nuggets-focus-main">
                  <span className="round-icon"><Icon size={20} strokeWidth={1.9} /></span>
                  <div>
                    <span className="nuggets-focus-kicker">{track.shortLabel} · {ladder.length} drill{ladder.length === 1 ? "" : "s"} on one design</span>
                    <h2>{parentMeta.title}</h2>
                    <p>{parentMeta.description}</p>
                    <LadderMix mix={difficultyMix(ladder)} />
                  </div>
                </div>
                <div className="nuggets-focus-actions">
                  {ladder[0] && (
                    <button type="button" className="btn btn-primary" disabled={!authReady || (signedIn && !canStart)} onClick={() => {
                      if (parentMeta.access !== "free" && !isPlusUser) { onLockRound?.(parentFilter); return; }
                      startNugget(ladder[0].id);
                    }}>
                      <Play size={15} /> Start at level 1
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" disabled={!authReady || (signedIn && !canStart)} onClick={startRandom}>
                    <Dices size={16} /> {difficultyFilter ? `Random ${difficultyMeta(difficultyFilter).label.toLowerCase()} drill` : "Random drill"}
                  </button>
                  <Link className="btn btn-ghost btn-sm" to={nuggetsHref({ track: parentMeta.track || trackFilter })}>All questions</Link>
                </div>
                {design && <NuggetBrief prompt={parentMeta} design={design} />}
              </div>
            );
          })()}

          {showQuestionGrid && (
            <div className="nuggets-parent-picker">
              {trackFilter === "all" && (
                <header className="nuggets-section-head nuggets-section-head-compact">
                  <h2>Browse by question</h2>
                  <p className="nuggets-section-lede">Each design round includes a handful of short incident drills.</p>
                </header>
              )}
              <div className="rounds nuggets-parent-rounds">
                {loadingParents
                  ? Array.from({ length: 6 }, (_, index) => <RoundCardSkeleton key={index} />)
                  : visibleParents.map((parent, index) => (
                    <NuggetParentCard
                      key={parent.id}
                      parent={parent}
                      index={index}
                      to={nuggetsHref({ track: trackFilter, parent: parent.id })}
                    />
                  ))}
              </div>
              {!loadingParents && !visibleParents.length && (
                <div className="lib-empty">
                  <p>{trackFilter !== "all"
                    ? `No questions with incident drills for ${activeTrack?.shortLabel ?? "this discipline"} yet. Try another tab.`
                    : "No questions with incident drills yet. Check back soon."}</p>
                </div>
              )}
            </div>
          )}

          {showDrillGrid && scoped.length > 0 && (
            <DifficultyFilter
              items={scoped}
              active={difficultyFilter}
              hrefFor={(difficulty) => nuggetsHref({ track: trackFilter, parent: parentFilter, browse: activeBrowse, difficulty })}
            />
          )}

          {showDrillGrid && showBrowseDrillList && grouped.size > 0 && (
            <header className="nuggets-section-head nuggets-section-head-compact">
              <p className="lib-count" aria-live="polite"><strong>{filtered.length}</strong> drill{filtered.length === 1 ? "" : "s"}</p>
              <h2>{browseFreeDrills ? "Free incident drills" : "All incident drills"}</h2>
              <p className="nuggets-section-lede">
                {browseFreeDrills
                  ? "Grouped by parent question — each one is free to start without Plus."
                  : "Grouped by parent question — or use Random nugget above to skip the choice."}
              </p>
            </header>
          )}

          {showDrillGrid && [...grouped.entries()].map(([parentId, items]) => {
            const prompt = prompts.find((entry) => entry.id === parentId);
            const track = tracks.find((entry) => entry.id === prompt?.track);
            return (
              <div key={parentId} className="nuggets-group">
                {!parentFilter && (
                  <div className="row-head">
                    <h2>{prompt?.title ?? parentId}{track ? ` · ${track.shortLabel}` : ""}</h2>
                    <Link className="btn btn-ghost btn-sm" to={nuggetsHref({ track: trackFilter, parent: parentId })}>View all</Link>
                  </div>
                )}
                {(parentFilter ? DIFFICULTIES.filter(({ id }) => items.some((item) => item.difficulty === id)) : [null]).map((section) => {
                  const sectionItems = section ? items.filter((item) => item.difficulty === section.id) : items;
                  return (
                    <div key={section?.id ?? "all"} className="nuggets-ladder-section">
                      {section && (
                        <div className={`nuggets-ladder-head difficulty-${section.id}`}>
                          <h3>{section.label}</h3>
                          <p>{LADDER_COPY[section.id]}</p>
                        </div>
                      )}
                      <div className="rounds">
                        {sectionItems.map((item) => {
                          const index = cardIndex;
                          cardIndex += 1;
                          return (
                            <NuggetCard
                              key={item.id}
                              nugget={item}
                              index={index}
                              showParent={false}
                              disabled={startDisabled}
                              onStart={startNugget}
                              onLockRound={onLockRound}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
          {!filtered.length && !showQuestionGrid && (
            <div className="lib-empty">
              <p>{difficultyFilter && scoped.length
                ? `No ${difficultyFilter} drills here. Try another difficulty.`
                : browseFreeDrills
                ? "No free incident drills yet. Try All drills or browse by question."
                : trackFilter !== "all" && !parentFilter
                  ? `No incident drills for ${activeTrack?.shortLabel ?? "this discipline"} yet. Try another tab or check back soon.`
                  : "No published nuggets yet. Check back soon."}</p>
            </div>
          )}
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
