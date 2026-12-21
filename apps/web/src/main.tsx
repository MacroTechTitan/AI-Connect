import { Auth0Provider, type AppState } from "@auth0/auth0-react";
import React from "react";
import ReactDOM from "react-dom/client";
import { Route, Switch } from "wouter";
import { AdminEntry } from "./admin/AdminEntry.js";
import { App } from "./App.js";
import { NotFoundPage } from "./app/NotFoundPage.js";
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

// Top-level routes. /help and /ui render outside Auth0; /admin and the app
// render inside it (the backend requireAdmin middleware is the real admin
// gate). Vercel rewrites every path to index.html, so unknown paths reach
// NotFoundPage instead of a Vercel 404.
function Root() {
  if (isUiDemoQuery) return <UiDemoPage />;
  return (
    <Switch>
      <Route path="/ui" component={UiDemoPage} />
      <Route path="/help" nest>
        <HelpApp />
      </Route>
      <Route path="/admin" nest>
        {withAuth0(<AdminEntry />)}
      </Route>
      <Route path="/settings" nest>
        {withAuth0(<App />)}
      </Route>
      <Route path="/">{withAuth0(<App />)}</Route>
      <Route component={NotFoundPage} />
    </Switch>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
