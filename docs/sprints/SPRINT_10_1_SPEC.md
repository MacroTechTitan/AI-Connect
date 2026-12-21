# Sprint 10.1 — DevOS Workspace + Matt + Smoke-Test Fixes

Branch: sprint/10.1-devos-workspace
Start date: 2026-12-15
Estimated work: 4-6 days
Product positioning: "Signed-in users finally land in a real workspace. DevOS gets its UI, Matt is the assistant inside it, and the three P0s from the Sprint 10 smoke test are gone."

## Context

### Positioning decisions (Joseph, 2026-12-15)

- **DevOS is the platform** and the customer-facing name. DevOS holds the method, workflows and patterns (devos-docs, docs.devos.macrotechtitan.com).
- **AI Connect is the hosted app of DevOS** (aiconnect.macrotechtitan.com). The signed-in surface it gets in this sprint is the DevOS workspace.
- **Maximus is the free open-source engine** underneath (MacroTechTitan/MaximusAI): skills, packs, shared packages.
- **Matt is the character**: the in-app assistant inside the DevOS workspace (the way Dot is ChatGPT's). Matt is not a separate product and not a brand of its own.
- **ai.macrotechtitan.com points to AI Connect.** The old "Matt — Super Framework" page (OmniLang repo) is retired. Its workspace layout (Code / Chat / Deploy) is the reference for the shell built here; its multi-syntax transpiler, platform AI credits, $45 tier and unverified stats are not carried over.

Doctrine constraint (Maximus CLAUDE.md): the human is the brain, Maximus is the muscle. Matt explains, drafts and runs the skill the user picks. Matt never acts on its own, never claims to decide, and never calls anything "autonomous".

### Smoke-test P0s this sprint closes (from SPRINT_10_1_BACKLOG.md)

1. Signed-in users see the marketing landing page instead of an app.
2. `/settings`, `/projects`, `/integrations` return Vercel 404 — the web app has no client-side router.
3. `GET /api/subscription` errors for the admin user (likely `bootstrapSubscriptions` never ran in production).

Plus P1: pricing tiles shown to Pro users; P2: signed-in identity card buried; SEC P1: `resolveWebOrigin` trusts the request `Origin` header.

## Pre-flight (operator, before Commit 2)

These are production reads/writes, not code. They run before any code that depends on them.

1. **Diagnose the subscription P0 (read-only).** Supabase SQL Editor on project `rmbolhoizdwykpqmlhzw` (never the OQ-Supabase MCP):
   - does a `subscriptions` row exist for the admin user;
   - Render logs for `GET /api/subscription` 4xx/5xx.
2. **If no row:** run `bootstrapSubscriptions` against production once (grandfather existing users to Pro). Production write — needs Joseph's explicit yes, and runs from the Render Shell, never with a secret on a command line.
3. Re-check `GET /api/subscription` from the signed-in app. If it still fails, the fix becomes a code commit in this sprint (Commit 6), not an ops step.

## What ships in Sprint 10.1

In execution order. One logical change per commit.

### 1. Sprint spec doc (this file)

### 2. Client-side routing + Vercel SPA fallback

- Add `wouter` (≈2 kB, hook-based, no provider tree) as the router. Rationale over react-router: the app has four top-level surfaces and no nested data loading; wouter adds no architectural weight. Recorded in `docs/PROJECT_TEMPLATE_OVERRIDES.md`.
- `main.tsx` stops branching on `window.location.pathname`; routes:
  - `/` — marketing landing (signed out) · redirect to `/app` (signed in)
  - `/app` — workspace home
  - `/app/projects`, `/app/integrations`, `/app/settings`, `/app/billing`
  - `/help`, `/help/*` — unchanged component, now routed (still outside Auth0)
  - `/admin`, `/admin/*` — unchanged component, now routed (inside Auth0; `requireAdmin` stays the real gate)
  - `/ui` — design-system demo, unchanged
  - anything else — in-app 404 with a link home
- `apps/web/vercel.json`: add a rewrite of all non-asset paths to `/index.html` so deep links and refreshes never hit Vercel's 404.
- Existing query-string flows keep working: `?github_installed=1&installation_id=…`, Stripe Checkout return URLs, Auth0 `redirect_uri`. Auth0 `redirect_uri` stays `window.location.origin`; after login the `/` → `/app` redirect handles landing.

### 3. DevOS workspace shell

Layout taken from the retired Matt page, rebuilt with the Sprint 8 design system (tokens + primitives; no Tailwind):

- **Top bar:** DevOS wordmark (left) · page title · Matt toggle · user menu (avatar/email, role badge, Help, Admin if `is_admin`, Sign out) (right).
- **Left nav:** Home · Projects · Integrations · Settings · Billing · Help. Admin appears only for admins.
- **Right drawer:** Matt (Commit 7). Closed by default, remembered per browser.
- Product strings live in one constant (`apps/web/src/lib/brand.ts`: `PLATFORM_NAME = "DevOS"`, `APP_NAME = "AI Connect"`, `ASSISTANT_NAME = "Matt"`) so a later rename is a one-line change.
- Replaces the "Signed in as … · Hide settings · Help · Admin · Sign out" card (P2).

### 4. Split `App.tsx` into routed pages (move, no behaviour change)

`App.tsx` is 3,064 lines with every panel inline. Move each panel into `apps/web/src/pages/`:

- `HomePage` — new: project count, integration count, tier, quick links (new project, add integration, add AI key), "Ask Matt" entry.
- `ProjectsPage` — existing Project Genesis UI (create, template pick, SSE progress).
- `IntegrationsPage` — existing `IntegrationsPanel` + all wizards/managers.
- `SettingsPage` — `KeysPanel` (BYOAI keys) + `PlatformCredentialsPanel`.
- `BillingPage` — `SubscriptionPanel` (+ Commit 5 changes).

Pure move: same components, same API calls, same state. Diff reviewed as moves. This commit will touch more than 10 files; it is split from the shell (Commit 3) and from behaviour changes (Commit 5) so each stays reviewable.

### 5. Billing page: show pricing only when it applies (P1)

`SubscriptionPanel` renders by tier:
- Pro, active: "Your plan: Pro" + renewal / grandfathered note + "Manage subscription". No pricing tiles, no Upgrade button.
- Free: pricing tiles + Upgrade.
- Load error: honest error state with Retry; never falls back to showing pricing as if the user were a prospect.

### 6. Subscription endpoint fix (only if pre-flight step 3 still fails)

Scope decided after the pre-flight read. If it needs schema changes: stop and ask.

### 7. Matt — in-app assistant drawer

- Right-side drawer available on every `/app/*` page.
- Uses the existing `POST /api/prompt` with the user's own provider key (BYOAI). No API change in 10.1; Matt's persona and page context are composed client-side into the prompt.
- Context sent: current page name, selected project name if any, and text the user pastes. Nothing is read from the user's repos or integrations in 10.1.
- **Skill buttons** (each maps to a Maximus skill; the user picks one and pastes the input): Review code · Explain · Write tests · Write docs · Security check. Output is shown, never applied.
- No persistence: conversation lives in component state (cleared on reload), consistent with the "prompt text is never persisted" privacy rule. Cost/tokens/latency shown per reply from the existing response metadata.
- Empty states: no provider key → "Add an AI key in Settings" link; Free-tier limits unchanged.
- Persona copy: direct, technical, dry; never says it decides, never says "autonomous".

### 8. Origin allowlist (SEC P1)

`resolveWebOrigin` in `routes/githubOAuth.ts` and `routes/subscription.ts` accepts the request `Origin` only if it is in an allowlist (`https://aiconnect.macrotechtitan.com`, `https://ai-connect-web.vercel.app`, `http://localhost:5173`); otherwise uses the default. Shared helper in `apps/api/src/lib/webOrigin.ts`, env override via `WEB_APP_ORIGINS` added to `lib/env.ts`.

### 9. Docs + testing

- `docs/sprints/SPRINT_10_1_TESTING.md` — smoke plan (below).
- Help Center: new article "Meet Matt"; update "What is AI Connect" to the DevOS / AI Connect / Maximus / Matt positioning.
- README §3 architecture note on the router.

## Build notes and deviations (2026-12-21)

- **Commit 4 headings:** Projects and Integrations pages use their panels' existing headings instead of adding a second one.
- **Commit 6 (subscription endpoint fix):** not built. The pre-flight read showed the admin user has an active Pro row, so the one-off bootstrap is not needed; the root cause is still open pending the `system_logs` read. The Billing page now shows the server's reason and HTTP status with a Retry button.
- **Commit 7 (Matt) modes:** mapped to Maximus skills that exist in `MacroTechTitan/MaximusAI` today: Ask (no skill), Review code (`maximus-code-review`, which covers security), Debug (`maximus-debug-incident`), Write tests (`maximus-eval-and-test`), Plan (`maximus-plan-implementation`). The spec's "Explain", "Write docs" and "Security check" buttons are replaced because there is no matching Maximus skill for docs, and security review is part of `maximus-code-review`.
- **Commit 8 (origins):** the allowlist is shared with CORS and defaults to today's CORS list (`https://aiconnect.macrotechtitan.com`, `http://localhost:5173`); `ai-connect-web.vercel.app` is not added because CORS does not allow it either. `WEB_APP_ORIGINS` overrides both.
- **Admin link:** stays visible to every signed-in user, as before; `/api/me` returns the org role, not `is_admin`, and the backend `requireAdmin` remains the gate.
- **Testing:** a Playwright golden-path suite now exists (`apps/web/e2e/`); see `SPRINT_10_1_TESTING.md`.

## Acceptance criteria

- [ ] Signed-in visit to `https://aiconnect.macrotechtitan.com/` lands on `/app`; signed-out visit shows the marketing page.
- [ ] Direct loads and refreshes of `/app/projects`, `/app/integrations`, `/app/settings`, `/app/billing`, `/help/github`, `/admin` render the right page (no Vercel 404).
- [ ] Unknown path shows the in-app 404.
- [ ] GitHub install return, Stripe Checkout return and Auth0 login all still complete.
- [ ] Billing page loads for the admin user and shows Pro without pricing tiles.
- [ ] Matt drawer answers with the user's key, shows cost/tokens/latency, persists nothing; with no key it shows the Settings link.
- [ ] Each Matt skill button produces output and applies nothing.
- [ ] A request with `Origin: https://evil.example` gets redirect URLs on the default origin.
- [ ] `pnpm -r build` and `pnpm -r typecheck` green; `/health` unchanged and DB-free.
- [ ] Main bundle does not grow by more than 30 kB over 600.81 kB.

## Out of scope

- Landing page rewrite to DevOS branding (separate approval; copy change only).
- DNS: `ai.macrotechtitan.com` → AI Connect (Cloudflare, operator task, tracked separately).
- maximus.macrotechtitan.com takeover from Perplexity (next unit of work).
- Matt streaming, memory, repo access, or any action beyond showing output.
- New `/api/prompt` fields (system prompt, streaming) — Sprint 11.
- Dependabot sweep + Vite 6 (PR #13) — separate PR, not this branch.
- Bundle code-splitting for /help and /admin.

## Stop and ask if

- The subscription fix needs a migration.
- Routing breaks the GitHub/Stripe/Auth0 return flows in a way that needs backend changes.
- Any panel can't be moved without changing its behaviour.
- The main bundle grows more than 30 kB.

## Merge and ship

Per MTTBuild: `git merge origin/master` into the branch, build + typecheck, PR via `gh pr create --body-file`, Vercel preview checked against the acceptance list, merge with `gh pr merge N --merge --admin --delete-branch=false`, verify `/health` and the live routes, then SPRINT_LOG + CHANGELOG direct to master.

## Roll back if

Signed-in users can't reach Integrations/Projects, or any return flow (GitHub, Stripe, Auth0) breaks in production: revert the merge commit on master, redeploy, then fix forward on a new branch.
