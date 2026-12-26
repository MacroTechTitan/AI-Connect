# Sprint 10.2 — Code, Deploy, Integrations Catalog, Matt Look

Branch: sprint/10.2-code-deploy-catalog (stacked on sprint/10.1-devos-workspace, PR #21)
Start date: 2026-12-21
Product positioning: "The rest of the Matt workspace: write code with Matt beside it, see where every project's deploy stands, and browse the connectors that actually exist."

## Context

Sprint 10.1 brought over the Matt page's layout and its Chat idea (the Matt drawer). The operator asked for the rest of the Matt UI (2026-12-21): the Code view, the Deploy view, the integrations catalog, and Matt's visual style. The source is the retired ai.macrotechtitan.com page; only what AI Connect can really back is built. No multi-syntax transpiler, no "80+ integrations", and no "8 deploy targets".

## What ships

1. **Code view** (`/app/code`)
   - A Monaco editor, loaded lazily so the main bundle doesn't carry it. It has highlighting for 16 languages, no language services, and one editor worker.
   - Actions: Review, Debug, Write tests and Explain with Matt. Each sends the selection, or the whole file, into the Matt drawer prefilled; the user still presses Send.
   - Matt replies get Copy, Download .md and Insert into editor. Insert puts the first code block at the cursor. On narrow screens the drawer closes after an insert.
   - Editor content lives in memory: it survives page switches and clears on reload.
2. **Deploy view** (`/app/deploy`)
   - Every project from `GET /api/projects`: provisioning state, template, subdomain, last update, and a link to `deployed_url` only when one exists.
   - A summary of the counts per state, and an empty state that links to Projects.
   - Nothing on this page deploys by itself.
3. **Integrations catalog** (top of `/app/integrations`)
   - The 8 types allowed by the `integrations_integration_type_check` constraint, grouped by category.
   - Each card shows its connected or needs-attention state, taken from the panel's own list.
   - Free users see a "Pro" tag on types outside `FEATURE_LIMITS.free`, and OpenClaw is marked "Local only".
   - "Set up" preselects the type in the existing add form and scrolls to it.
4. **Matt look**
   - The workspace shell gets a deep navy canvas with a blue and violet glow, a gradient DevOS wordmark and an active-nav accent.
   - Panels keep their own styles.
   - On screens 1100px or wider, page content clears the Matt drawer. Below 1100px the drawer never reopens by itself.

## Decisions

- **Editor: Monaco** (MIT), bundled locally through `loader.config({ monaco })` rather than loaded from a CDN. The editor chunk is lazy (about 2.3 MB, about 600 kB gzip) and loads only on `/app/code`. The main chunk grew from 620.4 kB to 631.4 kB.
- **Matt modes:** an "Explain" mode is added with no Maximus skill attached. It says so in the UI tooltip and in the help article.
- **`IntegrationsPanel` props:** two additive props, `requestedType` and `onListChanged`. There is no behaviour change when they are unset.

## Out of scope (Sprint 10.3)

- Opening files from a connected GitHub repo
- Project detail and provisioning timeline
- Health probes
- Usage and cost page
- Command palette
- Onboarding checklist
- Light-mode fix
- Public status page
- Matt to GitHub issue

## Acceptance criteria

- [x] `/app/code` loads the editor. The actions are disabled while the editor is empty. Review sends the prefilled selection-or-file and nothing is sent until Send is pressed. Insert puts Matt's code block into the editor. Content survives a page switch.
- [x] `/app/deploy` shows each project's real state, and a URL link only when `deployed_url` is set. The empty state links to Projects.
- [x] The catalog shows 8 cards with the connected state from the API, a Pro tag for Free users, and Set up preselects and scrolls to the add form.
- [x] The golden-path suite passes at 1366x768 and on Pixel 7.
- [x] `pnpm -r build` and `pnpm -r typecheck` are clean.
