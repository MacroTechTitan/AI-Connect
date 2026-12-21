// Test-only stand-in for @auth0/auth0-react, aliased in by vite.e2e.config.ts.
// Signed-in state comes from localStorage "e2e.auth" ("1" = signed in) so a
// spec can choose it before the page loads. Never bundled into production.
import type { ReactNode } from "react";

export type AppState = { returnTo?: string; [k: string]: unknown };

declare global {
  interface Window {
    __e2eLogins?: unknown[];
  }
}

const signedIn = () => window.localStorage.getItem("e2e.auth") === "1";

export function Auth0Provider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useAuth0() {
  const isAuthenticated = signedIn();
  return {
    isAuthenticated,
    isLoading: false,
    user: isAuthenticated ? { email: "e2e-user@aiconnect.test" } : undefined,
    getAccessTokenSilently: async () => "e2e-token",
    loginWithRedirect: async (opts?: unknown) => {
      (window.__e2eLogins ??= []).push(opts ?? null);
    },
    logout: () => {
      window.localStorage.removeItem("e2e.auth");
    },
  };
}
