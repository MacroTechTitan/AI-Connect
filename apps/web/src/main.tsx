import { Auth0Provider, type AppState } from "@auth0/auth0-react";
import React from "react";
import ReactDOM from "react-dom/client";
import { Redirect, Route, Switch } from "wouter";
import { AdminEntry } from "./admin/AdminEntry.js";
import { LandingPage } from "./app/LandingPage.js";
import { NotFoundPage } from "./app/NotFoundPage.js";
import { StatusPage } from "./app/StatusPage.js";
import { Workspace } from "./app/Workspace.js";
import { HelpApp } from "./help/HelpApp.js";
import "./index.css";
import { injectTokens } from "./ui/tokens.js";
import { UiDemoPage } from "./ui/__demos__/UiDemoPage.js";

// Inject design tokens as --ai-* CSS custom properties at the document root
// before any component renders, so token-driven styles resolve on first paint.
injectTokens();

// After Auth0 login the SDK lands on window.location.origin. If the login was
// started from a deep link it carries appState.returnTo; send the user back
// there instead of leaving them on "/".
function onRedirectCallback(appState?: AppState) {
  const target =
    typeof appState?.returnTo === "string" && appState.returnTo.startsWith("/")
      ? appState.returnTo
      : window.location.pathname;
  window.history.replaceState({}, "", target);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

// Shared Auth0 wrapper for the authenticated surfaces (app + admin).
function withAuth0(children: React.ReactNode) {
  return (
    <Auth0Provider
      domain={import.meta.env.VITE_AUTH0_DOMAIN}
      clientId={import.meta.env.VITE_AUTH0_CLIENT_ID}
      authorizationParams={{
        redirect_uri: window.location.origin,
        audience: import.meta.env.VITE_AUTH0_AUDIENCE,
        scope: "openid profile email",
      }}
      cacheLocation="localstorage"
      useRefreshTokens
      onRedirectCallback={onRedirectCallback}
    >
      {children}
    </Auth0Provider>
  );
}

// The design-system demo is also reachable with ?ui=demo on any path.
const isUiDemoQuery = window.location.search.includes("ui=demo");

// The API still sends people to the pre-10.1 paths: GitHub install returns
// to /settings/integrations, Stripe Checkout and the portal to
// /settings/billing, and tier errors carry upgrade_url "/settings/billing".
// Forward them into the workspace with the query string intact.
const SETTINGS_FORWARDS: Record<string, string> = {
  "/settings/integrations": "/app/integrations",
  "/settings/billing": "/app/billing",
};

function SettingsRedirect() {
  const path = window.location.pathname.replace(/\/+$/, "");
  const target = SETTINGS_FORWARDS[path] ?? "/app/settings";
  // "~" makes the target absolute; inside a nested route wouter would
  // otherwise resolve it under /settings.
  return <Redirect to={`~${target}${window.location.search}`} replace />;
}

// Top-level routes. /help and /ui render outside Auth0; /admin and the app
// render inside it (the backend requireAdmin middleware is the real admin
// gate). Vercel rewrites every path to index.html, so unknown paths reach
// NotFoundPage instead of a Vercel 404.
function Root() {
  if (isUiDemoQuery) return <UiDemoPage />;
  return (
    <Switch>
      <Route path="/ui" component={UiDemoPage} />
      <Route path="/status" component={StatusPage} />
      <Route path="/help" nest>
        <HelpApp />
      </Route>
      <Route path="/settings" nest>
        <SettingsRedirect />
      </Route>
      {/* One Auth0Provider for every authenticated surface, so the login
          callback (which lands on "/") and the page it returns to share the
          same session instead of re-initializing. */}
      <Route>
        {withAuth0(
          <Switch>
            <Route path="/admin" nest>
              <AdminEntry />
            </Route>
            <Route path="/app" nest>
              <Workspace />
            </Route>
            <Route path="/" component={LandingPage} />
            <Route component={NotFoundPage} />
          </Switch>,
        )}
      </Route>
    </Switch>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
