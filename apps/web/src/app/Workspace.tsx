import "./Workspace.css";

import { useAuth0 } from "@auth0/auth0-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Link, Route, Switch, useLocation } from "wouter";

import { SessionExpiredNotice } from "../components/SessionExpiredNotice";
import { UpgradePromptModal } from "../components/UpgradePromptModal";
import { authedFetch, isSessionExpired } from "../lib/api";
import { APP_NAME, ASSISTANT_NAME, PLATFORM_NAME } from "../lib/brand";
import { CommandPalette, OPEN_PALETTE_EVENT } from "./CommandPalette";
import { MattContext, type MattApi, type MattSeed } from "./matt/MattContext";
import { MattDrawer } from "./matt/MattDrawer";
import { NotFoundPage } from "./NotFoundPage";
import type { TierLimitHandler } from "./panels";
import { BillingPage } from "./pages/BillingPage";
import { CodePage, EMPTY_CODE, type CodeState } from "./pages/CodePage";
import { DeployPage } from "./pages/DeployPage";
import { ProjectDetailPage } from "./pages/ProjectDetailPage";
import { UsagePage } from "./pages/UsagePage";
import { HomePage } from "./pages/HomePage";
import { IntegrationsPage } from "./pages/IntegrationsPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { SettingsPage } from "./pages/SettingsPage";

interface MeShape {
  email: string | null;
  role: string;
  organization: { id: string; name: string; slug: string } | null;
}

const NAV: { href: string; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/code", label: "Code" },
  { href: "/deploy", label: "Deploy" },
  { href: "/integrations", label: "Integrations" },
  { href: "/usage", label: "Usage" },
  { href: "/settings", label: "Settings" },
  { href: "/billing", label: "Billing" },
];

const TITLES: Record<string, string> = {
  "/": "Home",
  "/projects": "Projects",
  "/code": "Code",
  "/deploy": "Deploy",
  "/integrations": "Integrations",
  "/usage": "Usage",
  "/settings": "Settings",
  "/billing": "Billing",
};

// The signed-in DevOS workspace, mounted at /app (wouter `nest`, so paths in
// here are relative: "/" is /app, "/billing" is /app/billing).
export function Workspace() {
  const {
    isAuthenticated,
    isLoading,
    user,
    getAccessTokenSilently,
    loginWithRedirect,
    logout,
  } = useAuth0();
  const [location] = useLocation();
  const [me, setMe] = useState<MeShape | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [upgradePrompt, setUpgradePrompt] = useState<{
    reason: string;
    limitHit: string;
  } | null>(null);
  const [mattOpen, setMattOpen] = useState<boolean>(() => readMattOpen());
  const toggleMatt = useCallback((next: boolean) => {
    setMattOpen(next);
    writeMattOpen(next);
  }, []);
  const [mattSeed, setMattSeed] = useState<MattSeed | null>(null);
  const [insertTarget, setInsertTargetState] = useState<
    ((t: string) => void) | null
  >(null);
  // Code view content lives here (memory only) so it survives page switches.
  const [code, setCode] = useState<CodeState>(EMPTY_CODE);
  // Stable, so pages can depend on it without re-running their effects.
  const setInsertTarget = useCallback(
    // Wrap in a thunk: React would otherwise call the function as an updater.
    (fn: ((t: string) => void) | null) => setInsertTargetState(() => fn),
    [],
  );
  const ask = useCallback((skillId: string, input: string) => {
    setMattSeed({ skillId, input, nonce: Date.now() });
    setMattOpen(true);
    writeMattOpen(true);
  }, []);
  const [pageContext, setPageContextState] = useState<string | null>(null);
  const setPageContext = useCallback((t: string | null) => setPageContextState(t), []);
  const mattApi = useMemo<MattApi>(
    () => ({ ask, insertTarget, setInsertTarget, setPageContext }),
    [ask, insertTarget, setInsertTarget, setPageContext],
  );
  const handleTierLimit = useCallback<TierLimitHandler>((reason, limitHit) => {
    setUpgradePrompt({ reason, limitHit });
  }, []);

  // Signed-out visitors to any /app path go to Auth0 and come back to the
  // same path (onRedirectCallback in main.tsx reads appState.returnTo).
  useEffect(() => {
    if (isLoading || isAuthenticated) return;
    void loginWithRedirect({
      appState: {
        returnTo: window.location.pathname + window.location.search,
      },
    });
  }, [isLoading, isAuthenticated, loginWithRedirect]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authedFetch("/api/me", {}, getAccessTokenSilently);
        if (!res.ok) throw new Error(`/api/me responded ${res.status}`);
        const body = (await res.json()) as Partial<MeShape> & {
          email?: string | null;
        };
        if (!cancelled && typeof body.role === "string") {
          setMe({
            email: body.email ?? null,
            role: body.role,
            organization: body.organization ?? null,
          });
        }
      } catch (err) {
        if (isSessionExpired(err)) {
          if (!cancelled) setSessionExpired(true);
          return;
        }
        console.error("[api/me] fetch failed:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, getAccessTokenSilently]);

  if (isLoading || !isAuthenticated) {
    return (
      <main className="ws-loading" aria-busy="true">
        <p>{isLoading ? "Loading…" : "Redirecting to sign in…"}</p>
      </main>
    );
  }

  const title =
    TITLES[location] ?? (location.startsWith("/projects/") ? "Project" : "");

  return (
    <MattContext.Provider value={mattApi}>
      <div className={mattOpen ? "ws ws--matt-open" : "ws"}>
        <header className="ws-top">
          <Link href="/" className="ws-brand">
            <span className="ws-brand__name">{PLATFORM_NAME}</span>
            <span className="ws-brand__app">{APP_NAME}</span>
          </Link>
          <span className="ws-top__title">{title}</span>
          <div className="ws-top__right">
            <button
              type="button"
              className="ws-top__cmd"
              onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
              aria-label="Open command palette"
              title="Command palette (Ctrl/⌘ + K)"
            >
              ⌘K
            </button>
            <button
              type="button"
              className="ws-matt-toggle"
              aria-pressed={mattOpen}
              onClick={() => toggleMatt(!mattOpen)}
            >
              {mattOpen ? `Close ${ASSISTANT_NAME}` : `Ask ${ASSISTANT_NAME}`}
            </button>
            <span className="ws-user" title={user?.email ?? undefined}>
              {user?.email}
              {me?.role ? <span className="ws-role">{me.role}</span> : null}
            </span>
            <a className="ws-top__link" href="/help">
              Help
            </a>
            {/* Visible to all, as before 10.1; the backend 403s non-admins. */}
            <a className="ws-top__link" href="/admin">
              Admin
            </a>
            <button
              type="button"
              className="ws-top__link"
              onClick={() =>
                logout({ logoutParams: { returnTo: window.location.origin } })
              }
            >
              Sign out
            </button>
          </div>
        </header>

        <nav className="ws-nav" aria-label="Workspace">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={
                location === item.href
                  ? "ws-nav__item is-active"
                  : "ws-nav__item"
              }
              aria-current={location === item.href ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <main className="ws-main">
          {sessionExpired ? <SessionExpiredNotice /> : null}
          <Switch>
            <Route path="/">
              <HomePage getAccessTokenSilently={getAccessTokenSilently} />
            </Route>
            <Route path="/projects">
              <Page>
                <ProjectsPage
                  getAccessTokenSilently={getAccessTokenSilently}
                  onTierLimit={handleTierLimit}
                />
              </Page>
            </Route>
            <Route path="/code">
              <CodePage
                code={code}
                onCodeChange={setCode}
                getAccessTokenSilently={getAccessTokenSilently}
              />
            </Route>
            <Route path="/deploy">
              <Page>
                <DeployPage getAccessTokenSilently={getAccessTokenSilently} />
              </Page>
            </Route>
            <Route path="/integrations">
              <Page>
                <IntegrationsPage
                  getAccessTokenSilently={getAccessTokenSilently}
                  onTierLimit={handleTierLimit}
                />
              </Page>
            </Route>
            <Route path="/projects/:id">
              {(params) => (
                <Page>
                  <ProjectDetailPage
                    key={params.id}
                    id={params.id}
                    getAccessTokenSilently={getAccessTokenSilently}
                  />
                </Page>
              )}
            </Route>
            <Route path="/usage">
              <Page>
                <UsagePage getAccessTokenSilently={getAccessTokenSilently} />
              </Page>
            </Route>
            <Route path="/settings">
              <Page>
                <SettingsPage getAccessTokenSilently={getAccessTokenSilently} />
              </Page>
            </Route>
            <Route path="/billing">
              <Page>
                <BillingPage getAccessTokenSilently={getAccessTokenSilently} />
              </Page>
            </Route>
            <Route component={NotFoundPage} />
          </Switch>
        </main>

        <CommandPalette pages={NAV} />
        <MattDrawer
          open={mattOpen}
          onClose={() => toggleMatt(false)}
          pageName={title || "Home"}
          getAccessTokenSilently={getAccessTokenSilently}
          seed={mattSeed}
        pageContext={pageContext}
        />

        {/* Fired when a Free user hits a tier limit on any page. */}
        <UpgradePromptModal
          open={upgradePrompt !== null}
          onClose={() => setUpgradePrompt(null)}
          reason={upgradePrompt?.reason ?? ""}
          limitHit={upgradePrompt?.limitHit ?? ""}
          getAccessTokenSilently={getAccessTokenSilently}
        />
      </div>
    </MattContext.Provider>
  );
}

// Matt's open/closed state is a per-browser convenience. Storage can be
// unavailable (private mode, blocked storage), so failures fall back to closed.
const MATT_OPEN_KEY = "devos.matt.open";

function readMattOpen(): boolean {
  try {
    // On narrow screens the drawer covers the page, so it never reopens by
    // itself there.
    if (window.innerWidth < 1100) return false;
    return window.localStorage.getItem(MATT_OPEN_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMattOpen(open: boolean): void {
  try {
    window.localStorage.setItem(MATT_OPEN_KEY, open ? "1" : "0");
  } catch {
    // ignore: the drawer still works, it just won't be remembered
  }
}

// Keeps the existing panel styles (.settings-block) for moved panels.
function Page({ children }: { children: ReactNode }) {
  return <section className="settings-block ws-page">{children}</section>;
}
