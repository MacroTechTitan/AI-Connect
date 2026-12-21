import type { Request } from "express";

import { env } from "./env.js";

// The production web app. Redirect URLs fall back to it whenever the request
// Origin is missing or not trusted.
export const DEFAULT_WEB_APP_URL = "https://aiconnect.macrotechtitan.com";

const DEFAULT_ORIGINS = [DEFAULT_WEB_APP_URL, "http://localhost:5173"];

function parseOrigins(raw: string | undefined): string[] {
  if (!raw) return DEFAULT_ORIGINS;
  const list = raw
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter((s) => s.length > 0);
  return list.length > 0 ? list : DEFAULT_ORIGINS;
}

// Trusted web-app origins, shared by CORS (index.ts) and resolveWebOrigin.
export const WEB_APP_ORIGINS: readonly string[] = parseOrigins(
  env.WEB_APP_ORIGINS,
);

export function isTrustedWebOrigin(origin: string): boolean {
  return WEB_APP_ORIGINS.includes(origin);
}

// The origin to build user-facing redirect URLs on (Stripe success/cancel/
// portal return, GitHub install return, Stripe onboarding). The request
// Origin header is attacker-controllable, so it is used only when it is in
// the allowlist; anything else gets the production app (Sprint 10.1 SEC P1).
export function resolveWebOrigin(req: Request): string {
  const origin = req.headers.origin;
  return typeof origin === "string" && isTrustedWebOrigin(origin)
    ? origin
    : DEFAULT_WEB_APP_URL;
}
