# Sprint 10.1 — Testing

## Automated: golden-path suite (runs before merge)

```
pnpm --filter @ai-connect/web test:e2e
```

Playwright builds the web app with `apps/web/vite.e2e.config.ts` (Auth0 stubbed, API pointed at `https://api.e2e.test` and answered by the specs) and runs every spec at 1366x768 and on a Pixel 7 profile. Fixture values live only in `apps/web/e2e/golden-path.spec.ts`.

Covered:

| Flow | Checks |
| --- | --- |
| Signed-out landing | Page renders; Sign in starts login with `returnTo: /app` |
| Signed-out deep link | `/app/billing?result=success` starts login with that exact `returnTo` |
| Public pages | `/help`, `/help#meet-matt`, `/ui` load without Auth0 |
| Unknown path | In-app 404 with a link home |
| Signed-in `/` | Redirects to `/app`; Home shows project, integration and plan counts from the API |
| Navigation | Each nav item routes, and a direct load of each `/app/*` page renders the same page |
| Stripe return | `/settings/billing?result=canceled` forwards to `/app/billing?result=canceled` |
| GitHub return | `/settings/integrations?github_error=…` shows the reason and cleans the URL |
| Billing, Pro | Plan shown, no pricing table |
| Billing, Free | Pricing table shown |
| Billing, load failure | Server reason + HTTP status + Retry, no pricing table |
| Matt | Review code sends one `/api/prompt` with the skill, page and input; reply, tokens and cost shown; Send stays in view; closes |
| Matt, no key | Shows the no-key message; its link opens `/app/settings` |

Every test also fails on any uncaught page error.

Screenshots for review (not part of the suite):

```
SCREENS=1 pnpm --filter @ai-connect/web exec playwright test e2e/screens.spec.ts
```

## Manual, after deploy (production)

1. Open https://aiconnect.macrotechtitan.com/ signed in: you land on `/app` with real counts.
2. Refresh on `/app/billing`: the page loads (no Vercel 404) and shows your plan without the pricing table.
3. Open Ask Matt, choose Review code, paste a short snippet, Send: a reply with model, tokens, cost and latency.
4. Integrations → Add GitHub: the install returns to `/app/integrations` and the wizard finishes.
5. `https://api.aiconnect.macrotechtitan.com/health` returns `{"status":"ok"}`.
