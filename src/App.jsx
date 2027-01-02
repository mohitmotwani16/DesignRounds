import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { api } from "./api.js";
import { identifyUser, PRIVATE_ZONE, track } from "./analytics.js";
import { AuthProvider, useAuth } from "./auth.jsx";
import { findPrompt, prompts, tracks } from "./data/prompts.js";
import { LEARN_PATH, topicMeta } from "./learn/catalog.js";
import { BackgroundHumanCheck } from "./components/BackgroundHumanCheck.jsx";
import { ConsentBanner } from "./components/ConsentBanner.jsx";
import { HumanCheck } from "./components/HumanCheck.jsx";
import { reportLearnPromptSignIn } from "./components/LearnLoginPrompt.jsx";
import { ReportProblemHost } from "./components/ReportProblem.jsx";
import { FullPageMessage, LockedPromptDialog } from "./components/ui.jsx";
import { SiteNav } from "./components/site.jsx";
import { recommendedFreeRound } from "./data/free-rounds.js";
import { Link, navigate, safeNext, shouldResetScrollOnNavigate, useRoute } from "./router.js";
import { applyMeta, routeMeta } from "./seo.js";
import AboutPage from "./pages/About.jsx";
import PrivacyPage from "./pages/Privacy.jsx";
import TermsPage from "./pages/Terms.jsx";
import RefundsPage from "./pages/Refunds.jsx";
import ContactPage from "./pages/Contact.jsx";
import { CommunityArticlePage, LearnHubPage, LearnTopicPage } from "./pages/Learn.jsx";
import LandingPage from "./pages/Landing.jsx";
import LibraryPage from "./pages/Library.jsx";
import NuggetsPage from "./pages/Nuggets.jsx";
import OnboardingPage from "./pages/Onboarding.jsx";
import PlusPage from "./pages/Plus.jsx";
import ProfilePage from "./pages/Profile.jsx";
import RoundPage from "./pages/RoundPage.jsx";
import SignInPage from "./pages/SignIn.jsx";

const WorkspaceRoute = lazy(() => import("./workspace/Workspace.jsx"));
const LearnWritePage = lazy(() => import("./pages/LearnWrite.jsx"));
const AdminPage = lazy(() => import("./pages/Admin.jsx"));
const InvitePage = lazy(() => import("./pages/Invite.jsx"));
const loadingScreen = <FullPageMessage title="Loading…"><LoaderCircle size={18} className="spin" /></FullPageMessage>;

class RouteErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error("[ui] route render failed:", error);
  }

  render() {
    if (this.state.error) {
      return (
        <FullPageMessage
          title="Something went wrong loading this page"
          action={<button type="button" className="button button-dark" onClick={() => navigate("/library")}>Back to library</button>}
        >
          {this.state.error.message || "Try refreshing. If it keeps happening, report a problem from the menu."}
        </FullPageMessage>
      );
    }
    return this.props.children;
  }
}

// `authStatus` lets the prerenderer render public pages as a signed-out visitor.
export default function App({ authStatus }) {
  return (
    <AuthProvider initialStatus={authStatus}>
      <BackgroundHumanCheck />
      <AnalyticsIdentity />
      <RouteArea />
      <ReportProblemHost />
      <ConsentBanner />
    </AuthProvider>
  );
}

// Pages that need an account. They hold the learner's own work and details.
const isAccountPath = (path) => path === "/welcome" || path === "/profile" || path === "/start-free" || path.startsWith("/workspace/") || path.startsWith("/start/")
  || path === "/learn/write" || path.startsWith("/learn/write/") || path === "/admin" || path.startsWith("/admin/") || path.startsWith("/start/nugget");

// Account pages are kept out of analytics recordings (src/analytics.js). The wrapper is
// always rendered, so moving between public and account pages doesn't remount the page.
// A visitor's design on /try/<id> (issue #147) is their own work too.
const isGuestRoundPath = (path) => /^\/try\/[a-z0-9-]+$/.test(path);

function RouteArea() {
  const { path } = useRoute();
  const zone = isAccountPath(path) || isGuestRoundPath(path) ? PRIVATE_ZONE : { style: PRIVATE_ZONE.style };
  return <div {...zone}><Routes /></div>;
}

function AnalyticsIdentity() {
  const { status, user } = useAuth();
  useEffect(() => {
    if (status !== "loading") identifyUser(status === "signed-in" ? user : null);
    if (status === "signed-in") reportLearnPromptSignIn();
  }, [status, user?.id, user?.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function Routes() {
  const { path, params, raw, hash } = useRoute();
  const auth = useAuth();
  const [lockedPromptId, setLockedPromptId] = useState(null);
  const prevRouteRef = useRef(raw);

  // Title, description, canonical and structured data follow the route.
  useEffect(() => { applyMeta(routeMeta(path)); }, [path]);
  // A new page starts at the top; query-only navigations too (e.g. /nuggets?q=…),
  // but not Nuggets browse tabs when only ?browse= changes. "/#section" scrolls itself (Landing).
  useEffect(() => {
    if (hash) return;
    const prev = prevRouteRef.current;
    if (shouldResetScrollOnNavigate(prev, raw)) window.scrollTo(0, 0);
    prevRouteRef.current = raw;
  }, [raw, hash]);

  // Browsing needs no account, and neither does designing a free round: visitors get
  // the canvas on /try/<id> and sign in when they submit (issue #147).
  const startPrompt = useCallback((promptId) => {
    const prompt = findPrompt(promptId);
    if (!prompt) return;
    if (prompt.access === "paid" && auth.user?.plan !== "plus") {
      track("plus_round_locked", { prompt_id: promptId });
      setLockedPromptId(promptId);
      return;
    }
    if (prompt.access === "free" && auth.status === "signed-out") {
      navigate(`/try/${promptId}`);
      return;
    }
    navigate(`/start/${promptId}`);
  }, [auth.user, auth.status]);

  const lockRound = useCallback((promptId) => {
    track("plus_round_locked", { prompt_id: promptId, via: "nugget" });
    setLockedPromptId(promptId);
  }, []);

  // A saved login survives a reload. Ask on a new browser session or network change;
  // reloads in the same session re-check Turnstile in the background.
  if (auth.status === "signed-in" && auth.humanCheckRequired && auth.humanVisible && !auth.humanLaunch && path !== "/signin") {
    return <HumanCheck />;
  }

  if (path === "/signin") {
    if (auth.status === "signed-in") {
      return <Redirect to={params.get("next") || "/library"} />;
    }
    return <SignInPage next={params.get("next")} error={params.get("error")} email={params.get("email") || ""} />;
  }

  if (isAccountPath(path)) {
    if (auth.status === "loading") return loadingScreen;
    if (auth.status !== "signed-in") {
      if (auth.error) {
        return <FullPageMessage title="Can't reach DesignRounds" action={<button className="button button-dark" onClick={auth.refresh}>Try again</button>}>{auth.error.message}</FullPageMessage>;
      }
      return <Redirect to={`/signin?next=${encodeURIComponent(raw)}`} />;
    }
    if (!auth.user.onboarded && path !== "/welcome") {
      return <Redirect to={`/welcome?next=${encodeURIComponent(raw)}`} />;
    }
  }

  if (path === "/welcome") return <OnboardingPage next={params.get("next")} />;
  if (path === "/start-free") {
    const prompt = recommendedFreeRound(auth.user);
    return prompt ? <Redirect to={`/start/${prompt.id}`} /> : <Redirect to="/library" />;
  }
  if (path.startsWith("/start/")) {
    if (path.startsWith("/start/nugget")) return <StartNugget query={params} />;
    return <StartRound promptId={path.slice("/start/".length)} />;
  }
  if (path.startsWith("/workspace/")) {
    return (
      <RouteErrorBoundary>
        <Suspense fallback={loadingScreen}>
          <WorkspaceRoute sessionId={path.slice("/workspace/".length)} />
        </Suspense>
      </RouteErrorBoundary>
    );
  }
  if (path === "/workspace") return <Redirect to="/library" />;
  if (isGuestRoundPath(path)) return <GuestRound promptId={path.slice("/try/".length)} />;

  return (
    <div className="site-shell site">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <SiteNav onStart={startPrompt} />
      <div id="main-content" tabIndex={-1} className="main-focus-target">
        <Page path={path} onStart={startPrompt} onLockRound={lockRound} />
      </div>
      {lockedPromptId && <LockedPromptDialog prompt={findPrompt(lockedPromptId)} alternative={freeAlternative(lockedPromptId)} onStart={startPrompt} onClose={() => setLockedPromptId(null)} />}
    </div>
  );
}

// Public pages (all prerendered) plus the profile.
function Page({ path, onStart, onLockRound }) {
  if (path === "/") return <LandingPage onStart={onStart} />;
  if (path === "/library") return <LibraryPage key="all" onStart={onStart} track="all" />;
  if (path === "/nuggets") return <NuggetsPage onLockRound={onLockRound} />;
  if (path === "/profile") return <ProfilePage onStart={onStart} />;
  if (path === "/about") return <AboutPage />;
  if (path === "/plus") return <PlusPage />;
  if (path === "/privacy") return <PrivacyPage />;
  if (path === "/terms") return <TermsPage />;
  if (path === "/refunds") return <RefundsPage />;
  if (path === "/contact") return <ContactPage />;

  const track = /^\/library\/([a-z-]+)$/.exec(path)?.[1];
  if (track && tracks.some((item) => item.id === track)) return <LibraryPage key={track} onStart={onStart} track={track} />;

  const round = /^\/system-design\/([a-z0-9-]+)$/.exec(path)?.[1];
  if (round && findPrompt(round)) return <RoundPage key={round} id={round} onStart={onStart} />;

  if (path === LEARN_PATH) return <LearnHubPage />;
  // Writing and reviewing community articles (signed in; checked above).
  if (path === "/learn/write") return <Suspense fallback={loadingScreen}><LearnWritePage /></Suspense>;
  const draft = /^\/learn\/write\/([a-z0-9-]+)$/.exec(path)?.[1];
  if (draft) return <Suspense fallback={loadingScreen}><LearnWritePage key={draft} id={draft} /></Suspense>;
  if (path === "/admin") return <Suspense fallback={loadingScreen}><AdminPage /></Suspense>;
  const reviewed = /^\/admin\/articles\/([0-9a-f-]+)$/.exec(path)?.[1];
  if (reviewed) return <Suspense fallback={loadingScreen}><AdminPage key={reviewed} articleId={reviewed} /></Suspense>;
  const invitation = /^\/invite\/([A-Za-z0-9_-]+)$/.exec(path)?.[1];
  if (invitation) return <Suspense fallback={loadingScreen}><InvitePage token={invitation} /></Suspense>;

  const topic = /^\/learn\/([a-z0-9-]+)$/.exec(path)?.[1];
  if (topic && topicMeta(topic)) return <LearnTopicPage key={topic} slug={topic} />;
  // Anything else under /learn is a community article (or "not found" if it isn't published).
  if (topic) return <CommunityArticlePage key={topic} slug={topic} />;
  // The old guide URLs moved to /learn (the host also redirects them permanently).
  const guide = /^\/guide\/([a-z0-9-]+)$/.exec(path)?.[1];
  if (guide && topicMeta(guide)) return <Redirect to={`${LEARN_PATH}/${guide}`} />;

  return <NotFound />;
}

// A free round from the same discipline (falling back to any free round).
function freeAlternative(promptId) {
  const locked = findPrompt(promptId);
  return prompts.find((prompt) => prompt.access === "free" && prompt.track === locked?.track) ?? prompts.find((prompt) => prompt.access === "free");
}

export function NotFound() {
  return (
    <main className="not-found wrap">
      <span className="kicker">404</span>
      <h1>This page doesn't exist.</h1>
      <p>The link may be out of date, or the address may have a typo.</p>
      <div className="hero-ctas">
        <Link className="btn btn-primary btn-lg" to="/">Go to the home page</Link>
        <Link className="btn btn-ghost btn-lg" to="/library">Browse the questions</Link>
      </div>
    </main>
  );
}

function Redirect({ to }) {
  useEffect(() => { navigate(safeNext(to), { replace: true }); }, [to]);
  return loadingScreen;
}

// A free round for a visitor: the canvas works, and the design stays in this browser
// until they sign in (issue #147). Signed-in learners and Plus rounds go the usual way.
function GuestRound({ promptId }) {
  const auth = useAuth();
  const prompt = findPrompt(promptId);
  if (!prompt) return <NotFound />;
  if (prompt.access !== "free") return <Redirect to={`/system-design/${promptId}`} />;
  if (auth.status === "loading") return loadingScreen;
  if (auth.status === "signed-in") return <Redirect to={`/start/${promptId}`} />;
  return (
    <RouteErrorBoundary>
      <Suspense fallback={loadingScreen}>
        <WorkspaceRoute guestPromptId={promptId} />
      </Suspense>
    </RouteErrorBoundary>
  );
}

function StartNugget({ query }) {
  const [error, setError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    const body = query.get("id")
      ? { nuggetId: query.get("id") }
      : query.get("parent")
        ? { parentPromptId: query.get("parent"), pick: "random_nugget" }
        : { pick: "random_nugget" };
    api.startNuggetSession(body)
      .then(({ session }) => { if (!cancelled) navigate(`/workspace/${session.id}`, { replace: true }); })
      .catch((startError) => { if (!cancelled) setError(startError); });
    return () => { cancelled = true; };
  }, [query]);
  if (error) {
    return <FullPageMessage title="Couldn't start the drill" action={<button className="button button-dark" onClick={() => navigate("/nuggets")}>Back to nuggets</button>}>{error.message}</FullPageMessage>;
  }
  return <FullPageMessage title="Preparing your drill…"><LoaderCircle size={18} className="spin" /></FullPageMessage>;
}

// Creates or resumes the learner's round on the server, then opens the workspace.
function StartRound({ promptId }) {
  const [error, setError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    api.startSession(promptId)
      .then(({ session }) => {
        if (cancelled) return;
        track("round_started", { prompt_id: promptId });
        navigate(`/workspace/${session.id}`, { replace: true });
      })
      .catch((startError) => { if (!cancelled) setError(startError); });
    return () => { cancelled = true; };
  }, [promptId]);

  if (error) {
    const title = error.code === "PLAN_REQUIRED" ? "This is a Plus round" : error.code === "NOT_FOUND" ? "Design round not found" : "Couldn't start the round";
    return <FullPageMessage title={title} action={<button className="button button-dark" onClick={() => navigate("/library")}>Back to library</button>}>{error.message}</FullPageMessage>;
  }
  return <FullPageMessage title="Preparing your round…"><LoaderCircle size={18} className="spin" /></FullPageMessage>;
}
