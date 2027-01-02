import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock3, Crown, Layers2, LockKeyhole, LockKeyholeOpen, LogOut, Menu, X } from "lucide-react";
import { findPrompt, getTrack, tracks } from "../data/prompts.js";
import { DIFFICULTIES, difficultyMeta } from "../data/nuggets.js";
import { CATEGORIES, LEARN_PATH, topicMeta, topicPath } from "../learn/catalog.js";
import { isPlus, useAuth } from "../auth.jsx";
import { Link, navigate, useRoute } from "../router.js";
import { roundPath, trackPath } from "../seo.js";
import { Avatar, ThemePicker, UserMenu, promptIcon } from "./ui.jsx";
import { openReportProblem } from "./ReportProblem.jsx";
import { StartRoundButton } from "./StartRound.jsx";
import { AnimatePresence, motion } from "motion/react";
import { SPRING_UI, usePrefersReducedMotion } from "../motion/presets.js";

// Landing-page sections linked from the header and footer, as /#<id> anchors.
export const SECTIONS = [
  { id: "how", label: "How it works" },
  { id: "pricing", label: "Pricing" },
  { id: "faq", label: "FAQ" },
];

export function Logo() {
  return (
    <Link className="logo" to="/" aria-label="DesignRounds home">
      <span className="logo-mark"><Layers2 strokeWidth={2.4} /></span>
      <span>design<b>rounds</b></span>
    </Link>
  );
}

export function SiteNav({ onStart }) {
  const { status, user, signOut } = useAuth();
  const { path } = useRoute();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [heroCtaInView, setHeroCtaInView] = useState(true);
  const sheetRef = useRef(null);
  const showLandingCta = path === "/" && !heroCtaInView && typeof onStart === "function";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (path !== "/") {
      setHeroCtaInView(true);
      return undefined;
    }
    let observer;
    let cancelled = false;
    const watch = () => {
      if (cancelled) return;
      const target = document.getElementById("lp-hero-cta");
      if (!target) {
        window.requestAnimationFrame(watch);
        return;
      }
      observer = new IntersectionObserver(
        ([entry]) => { if (!cancelled) setHeroCtaInView(entry.isIntersecting); },
        { rootMargin: "-68px 0px 0px 0px", threshold: 0 },
      );
      observer.observe(target);
    };
    watch();
    return () => { cancelled = true; observer?.disconnect(); };
  }, [path]);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === "Escape") setOpen(false); };
    const onDown = (event) => { if (!sheetRef.current?.contains(event.target)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDown); };
  }, [open]);

  const reduceMotion = usePrefersReducedMotion();
  const signedIn = status === "signed-in";
  const close = () => setOpen(false);
  const current = (match) => (match ? "page" : undefined);
  const navLinks = (profileLabel) => (
    <>
      <Link className="nav-link-btn" to={LEARN_PATH} onClick={close} aria-current={current(path === LEARN_PATH || path.startsWith(`${LEARN_PATH}/`))}>Learn</Link>
      <Link className="nav-link-btn" to="/library" onClick={close} aria-current={current(path.startsWith("/library") || path.startsWith("/system-design/"))}>Library</Link>
      <Link className="nav-link-btn" to="/nuggets" onClick={close} aria-current={current(path.startsWith("/nuggets"))}>Drills</Link>
      {signedIn && <Link className="nav-link-btn" to="/profile" onClick={close} aria-current={current(path === "/profile")}>{profileLabel}</Link>}
      {SECTIONS.map((item) => <Link key={item.id} className="nav-link-btn" to={`/#${item.id}`} onClick={close}>{item.label}</Link>)}
    </>
  );
  const sheetBody = (
    <>
      <nav aria-label="Mobile">
        {navLinks("My Account")}
        {signedIn && user?.isAdmin && (
          <Link className="nav-link-btn" to="/admin" onClick={close} aria-current={current(path === "/admin" || path.startsWith("/admin/"))}>Admin</Link>
        )}
      </nav>
      <div className="nav-sheet-actions">
        {signedIn ? (
          <>
            <span className="nav-sheet-identity ph-mask" data-clarity-mask="true"><Avatar user={user} size="md" /><span>{user.email}</span></span>
            <button className="btn btn-ghost" onClick={async () => { close(); await signOut(); navigate("/"); }}><LogOut size={15} /> Sign out</button>
          </>
        ) : (
          <>
            <Link className="btn btn-primary" to="/library" onClick={close}>Start practicing <ArrowRight size={15} /></Link>
            <Link className="btn btn-ghost" to="/signin" onClick={close}>Sign in</Link>
          </>
        )}
      </div>
    </>
  );

  return (
    <header className={`nav ${scrolled || open ? "scrolled" : ""}`}>
      <div className="wrap nav-inner" ref={sheetRef}>
        <Logo />
        <nav className="nav-links" aria-label="Main">{navLinks("My rounds")}</nav>
        <div className="nav-actions">
          {signedIn && <UserMenu />}
          {status === "signed-out" && (
            <>
              <Link className="btn btn-quiet btn-sm" to="/signin">Sign in</Link>
              <Link className="btn btn-primary btn-sm" to="/library">Start practicing <ArrowRight size={15} className="nudge" /></Link>
            </>
          )}
        </div>
        <div className="nav-mobile-actions">
          {showLandingCta && (
            <StartRoundButton onStart={onStart} compact className="btn btn-primary btn-sm nav-start-cta" />
          )}
          <button className="nav-burger" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <AnimatePresence>
          {open && (
            reduceMotion ? (
              <div key="nav-sheet" className="nav-sheet">{sheetBody}</div>
            ) : (
              <motion.div
                key="nav-sheet"
                className="nav-sheet"
                initial={{ opacity: 0, y: -14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={SPRING_UI}
              >
                {sheetBody}
              </motion.div>
            )
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}

// Guides people search for most, linked from every page.
const POPULAR = ["system-design-interview-questions", "hld-vs-lld", "caching", "load-balancing", "consistent-hashing", "sharding", "cap-theorem", "event-streaming-kafka", "rate-limiting"];

export function SiteFooter() {
  // Sign in is offered only once we know the visitor is signed out, so a signed-in
  // reader never sees it flash in while their session loads.
  const { status } = useAuth();
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <Logo />
            <p>System design interview practice the way interviews actually go: design it, explain it, defend it.</p>
          </div>
          <div>
            <h2>Product</h2>
            <ul>
              <li><Link to="/library">Practice library</Link></li>
              <li><Link to="/nuggets">Incident drills</Link></li>
              <li><Link to="/plus">Plus</Link></li>
              {SECTIONS.map((item) => <li key={item.id}><Link to={`/#${item.id}`}>{item.label}</Link></li>)}
              <li><Link to="/about">About</Link></li>
              <li><Link to="/privacy">Privacy</Link></li>
              <li><Link to="/terms">Terms</Link></li>
              <li><Link to="/refunds">Refunds</Link></li>
              <li><Link to="/contact">Contact</Link></li>
              <li><button type="button" className="foot-link-button" onClick={openReportProblem}>Report a problem</button></li>
            </ul>
          </div>
          <div>
            <h2>Disciplines</h2>
            <ul>
              {tracks.map((track) => <li key={track.id}><Link to={trackPath(track.id)}>{track.shortLabel}</Link></li>)}
            </ul>
          </div>
          <div>
            <h2>Learn</h2>
            <ul>
              <li><Link to={LEARN_PATH}>System design handbook</Link></li>
              {CATEGORIES.find((category) => category.id === "roadmaps").topics.map((topic) => <li key={topic.slug}><Link to={topicPath(topic.slug)}>{topic.short}</Link></li>)}
              <li><Link to={topicPath("system-design-interview")}>Interview preparation</Link></li>
              {status === "signed-in" && <li><Link to="/profile">My rounds</Link></li>}
              {status === "signed-out" && <li><Link to="/signin">Sign in</Link></li>}
            </ul>
          </div>
          <div>
            <h2>Popular topics</h2>
            <ul>
              {POPULAR.map(topicMeta).filter(Boolean).map((topic) => <li key={topic.slug}><Link to={topicPath(topic.slug)}>{topic.short}</Link></li>)}
            </ul>
          </div>
        </div>
        <div className="foot-bottom">
          <span>© {new Date().getFullYear()} DesignRounds. Made for engineers who like to think out loud.</span>
          <ThemePicker compact />
        </div>
      </div>
    </footer>
  );
}

const LEVEL = { Beginner: 1, Intermediate: 2, Advanced: 3 };

export function LevelMeter({ level }) {
  return <span className="level" data-level={LEVEL[level] || 1}><i aria-hidden="true"><b /><b /><b /></i>{level}</span>;
}

// The access badge for a round: Free, Plus (locked), or Unlocked for a Plus
// member looking at a Plus round.
export function AccessBadge({ round, user }) {
  if (round.access === "free") return <span className="badge badge-free">Free</span>;
  if (isPlus(user)) return <span className="badge badge-unlocked"><LockKeyholeOpen size={12} /> Unlocked</span>;
  return <span className="badge badge-plus"><Crown size={12} /> Plus</span>;
}

// A practice round in the catalog. The title links to the round's page (and the
// link covers the card); the chip starts the round directly.
export function RoundCard({ round, onStart, status, index = 0 }) {
  const { user } = useAuth();
  const Icon = promptIcon(round.icon);
  const track = getTrack(round.track);
  const unlocked = round.access !== "free" && isPlus(user);
  const playable = round.access === "free" || unlocked;
  return (
    <article className={`round tone-${track.color} ${unlocked ? "round-unlocked" : ""}`} style={{ "--i": index % 12 }}>
      <div className="round-top">
        <span className="round-icon"><Icon size={19} strokeWidth={1.9} /></span>
        <span className="round-badges">
          {status === "in_progress" && <span className="badge badge-progress">In progress</span>}
          {status === "completed" && <span className="badge badge-done"><Check size={12} /> Done</span>}
          <AccessBadge round={round} user={user} />
        </span>
      </div>
      <div className="round-track"><b>{track.shortLabel}</b><span>·</span><span>{round.category}</span></div>
      <h3><Link to={roundPath(round.id)}>{round.title}</Link></h3>
      <p>{round.description}</p>
      <div className="round-foot">
        <span className="round-facts">
          <LevelMeter level={round.difficulty} />
          <span><Clock3 size={13} /> {round.minutes} min</span>
        </span>
        <button className={`round-go ${playable ? "" : "locked"}`} onClick={() => onStart(round.id)} aria-label={`${playable ? (status === "in_progress" ? "Resume" : "Start") : "Plus round"}: ${round.title}`}>
          {playable ? (status === "in_progress" ? "Resume" : "Start") : <><LockKeyhole size={12} /> Plus</>}
          {playable && <ArrowRight size={13} className="nudge" />}
        </button>
      </div>
    </article>
  );
}

// A drill's difficulty as a pill: the bars and the word carry the meaning, the colour only helps.
export function DifficultyBadge({ difficulty, level = null, size = "md" }) {
  const meta = difficultyMeta(difficulty);
  if (!meta) return null;
  return (
    <span className={`difficulty difficulty-${meta.id}${size === "sm" ? " difficulty-sm" : ""}`}>
      <i aria-hidden="true"><b /><b /><b /></i>
      {level ? <><span className="difficulty-level">Level {level}</span><span aria-hidden="true">·</span></> : null}
      {meta.label}
    </span>
  );
}

// "2 easy · 2 medium · 2 hard": what a question's ladder holds.
export function LadderMix({ mix }) {
  if (!mix) return null;
  const parts = DIFFICULTIES.filter(({ id }) => mix[id] > 0);
  if (!parts.length) return null;
  return (
    <span className="ladder-mix" aria-label={parts.map(({ id, label }) => `${mix[id]} ${label.toLowerCase()}`).join(", ")}>
      {parts.map(({ id, label }) => (
        <span key={id} className={`ladder-mix-part difficulty-${id}`} aria-hidden="true">
          <i />{mix[id]} {label.toLowerCase()}
        </span>
      ))}
    </span>
  );
}

// Parent design question with incident drills — compact card for the nuggets catalog.
export function NuggetParentCard({ parent, to, index = 0 }) {
  const prompt = findPrompt(parent.id);
  const track = getTrack(parent.track || prompt?.track);
  const Icon = promptIcon(prompt?.icon);
  const access = parent.access ?? prompt?.access ?? "free";
  const count = parent.nuggetCount ?? 0;

  return (
    <Link className={`nugget-parent round tone-${track.color}`} to={to} style={{ "--i": index % 12 }}>
      <div className="nugget-parent-body">
        <div className="round-top">
          <span className="round-icon"><Icon size={19} strokeWidth={1.9} /></span>
          <span className="round-badges">
            {access === "paid" ? <span className="badge badge-plus"><Crown size={12} /> Plus</span> : <span className="badge badge-free">Free</span>}
          </span>
        </div>
        <div className="round-track"><b>{track.shortLabel}</b><span>·</span><span>{count} drill{count === 1 ? "" : "s"}, easy to hard</span></div>
        <h3>{parent.title}</h3>
        <LadderMix mix={parent.mix} />
      </div>
      <span className="nugget-parent-cta">
        Browse drills <ArrowRight size={14} className="nudge" />
      </span>
    </Link>
  );
}

// Incident drill card — same shell as RoundCard (tone outline, access badge, Plus lock).
// showParent: the card sits in a mixed list (not inside one question's ladder), so it says
// which discipline it belongs to and shows its difficulty in the footer instead.
export function NuggetCard({ nugget, onStart, onLockRound, disabled = false, index = 0, showParent = true }) {
  const { user } = useAuth();
  const parent = findPrompt(nugget.parentPromptId);
  const track = getTrack(nugget.track || parent?.track);
  const Icon = promptIcon(nugget.icon || parent?.icon);
  const access = nugget.access ?? parent?.access ?? "free";
  const round = { access };
  const unlocked = access !== "free" && isPlus(user);
  const playable = access === "free" || unlocked;

  const go = () => {
    if (disabled) return;
    if (!playable) {
      onLockRound?.(nugget.parentPromptId);
      return;
    }
    onStart?.(nugget.id);
  };

  return (
    <article
      className={`round tone-${track.color} ${unlocked ? "round-unlocked" : ""}`}
      style={{ "--i": index % 12 }}
      role={disabled ? undefined : "button"}
      tabIndex={disabled ? undefined : 0}
      aria-label={disabled ? undefined : `${playable ? "Start" : "Plus"} incident drill${nugget.level ? `, level ${nugget.level}` : ""}${nugget.difficulty ? `, ${nugget.difficulty}` : ""}: ${nugget.title}`}
      onClick={disabled ? undefined : go}
      onKeyDown={disabled ? undefined : (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          go();
        }
      }}
    >
      <div className="round-top">
        <span className="round-icon"><Icon size={19} strokeWidth={1.9} /></span>
        <span className="round-badges">
          <AccessBadge round={round} user={user} />
        </span>
      </div>
      <div className="round-track">
        {showParent ? <><b>{track.shortLabel}</b><span>·</span><span>Incident drill</span></> : <DifficultyBadge difficulty={nugget.difficulty} level={nugget.level} size="sm" />}
      </div>
      <h3>{nugget.title}</h3>
      <p>{nugget.symptomsPreview}…</p>
      <div className="round-foot">
        <span className="round-facts">
          {showParent && <DifficultyBadge difficulty={nugget.difficulty} size="sm" />}
          <span><Clock3 size={13} /> {nugget.minutes} min</span>
        </span>
        <button type="button" className={`round-go ${playable && !disabled ? "" : "locked"}`} disabled={disabled && playable} onClick={(event) => { event.stopPropagation(); go(); }} aria-hidden="true" tabIndex={-1}>
          {playable ? (disabled ? "…" : "Start") : <><LockKeyhole size={12} /> Plus</>}
          {playable && !disabled && <ArrowRight size={13} className="nudge" />}
        </button>
      </div>
    </article>
  );
}

export function RoundCardSkeleton() {
  return (
    <div className="round skeleton" aria-hidden="true">
      <div className="round-top"><span className="sk" style={{ width: 38, height: 38, borderRadius: 10 }} /><span className="sk" style={{ width: 52, height: 22, borderRadius: 99 }} /></div>
      <span className="sk" style={{ width: "40%", height: 12, marginTop: 18 }} />
      <span className="sk" style={{ width: "80%", height: 18, marginTop: 10 }} />
      <span className="sk" style={{ width: "95%", height: 12, marginTop: 12 }} />
      <span className="sk" style={{ width: "70%", height: 12, marginTop: 8 }} />
      <div className="round-foot"><span className="sk" style={{ width: 120, height: 12 }} /><span className="sk" style={{ width: 64, height: 28, borderRadius: 8 }} /></div>
    </div>
  );
}

// Adds .in to every .reveal element under `ref` as it scrolls into view.
export function useReveal(ref) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const items = root.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) { items.forEach((item) => item.classList.add("in")); return undefined; }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) { entry.target.classList.add("in"); observer.unobserve(entry.target); }
      }
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.08 });
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [ref]);
}
