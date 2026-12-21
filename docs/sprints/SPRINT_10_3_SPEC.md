# Sprint 10.3 — Workspace features (ten)

Stacked on Sprint 10.2 (`sprint/10.2-code-deploy-catalog`). No migrations, no
new env vars, no new third-party services. Every feature reads data AI Connect
already stores or a GitHub App installation the user already connected.

## Features

1. **Usage & cost page** (`/app/usage`) — `GET /api/usage?days=1..90`, org-scoped
   aggregates of the `prompts` log: totals, per model, per day. Matt calls are
   included (they go through `/api/prompt`). Costs are AI Connect's pricing-table
   estimates.
2. **Project detail** (`/app/projects/:id`) — `GET /api/projects/:id` and
   `/events` (Project Genesis provisioning timeline: step, status, duration, error).
3. **Live health check** — `GET /api/projects/:id/health`: one GET of the
   project's `deployed_url` with the public-HTTPS guard (`lib/publicUrl.ts`: https,
   443, no credentials, no IP literals, every resolved address public), redirects
   not followed, 8 s timeout. States: up / down / refused / no_url.
4. **Matt page context** — pages can hand Matt a one-line context (project detail
   does: name, state, template, URL), added to the prompt as `Page context:`.
5. **Matt → GitHub issue** — on a reply, when a validated GitHub integration
   exists: pick a repo, title prefilled from the first line, body = reply +
   "Drafted with Matt in DevOS". Nothing is sent until the user presses Create.
6. **Code: Open from GitHub** — browse a connected repo and open a text file into
   the editor (`GET /api/integrations/:id/github/contents`, 512 KB cap, binary and
   oversized files refused with a reason). Review prompts name `owner/repo@branch`.
7. **Command palette** — Ctrl/⌘+K or the top-bar button: pages, Matt modes, Help,
   Status.
8. **Getting-started checklist** on Home — key, integration, project, provisioned
   project, first Matt reply. Computed from real data; hidden when complete.
9. **Light-mode fix** — dark-only component styles no longer depend on the OS
   colour scheme (backlog P1 from 10.1).
10. **Public status page** (`/status`) — browser-side check of API `/health` and
    `/version`, plus the web build's commit and branch.

## Out of scope

Writing files back to GitHub; health checks on a schedule; usage export; any
navigation group changes beyond adding the Usage item next to the existing pages.

## Acceptance

- `pnpm -r build`, `pnpm -r typecheck` clean.
- `pnpm --filter @ai-connect/api test:db` (PGlite, production migrations) passes.
- Playwright golden paths for every feature at 1366x768 and Pixel 7.
