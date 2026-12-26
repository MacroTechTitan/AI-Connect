import { expect, test, type Page } from "@playwright/test";

// Sprint 10.3 golden paths. Same harness as golden-path.spec.ts: stubbed
// Auth0, API at https://api.e2e.test answered here. Fixture values exist
// only in this file.

const API = "https://api.e2e.test";
type Handler = (url: URL, method: string, body: unknown) => { status: number; body: unknown };

const PRO = {
  tier: "pro", status: "active", current_period_end: null, cancel_at_period_end: false,
  is_grandfathered: true, has_stripe_customer: false,
};
const GH_INTEGRATION = {
  id: "11111111-1111-4111-8111-111111111111", integration_type: "github", status: "validated",
  config: {}, include_in_projects: false, last_validated_at: null, validation_error: null,
  created_at: "2026-12-01T00:00:00Z",
};
const PROJECT = {
  id: "22222222-2222-4222-8222-222222222222", name: "Alpha", slug: "alpha", description: "Test project",
  provisioning_state: "provisioned", template_choice: "nextjs", subdomain: "alpha.example.test",
  deployed_url: "https://alpha.example.test", organization_id: "o", created_by_user_id: "u",
  created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-02T00:00:00Z",
};

async function setup(
  page: Page,
  o: {
    handlers?: [RegExp, Handler][];
    integrations?: unknown[];
    projects?: unknown[];
    keys?: unknown[];
    signedIn?: boolean;
  } = {},
) {
  if (o.signedIn !== false) {
    await page.addInitScript(() => window.localStorage.setItem("e2e.auth", "1"));
  }
  const calls: { method: string; path: string; search: string; body: unknown }[] = [];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${API}/**`, async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const body = route.request().postDataJSON() as unknown;
    calls.push({ method, path: url.pathname, search: url.search, body });
    const json = (status: number, b: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    for (const [re, h] of o.handlers ?? []) {
      if (re.test(url.pathname)) {
        const r = h(url, method, body);
        return json(r.status, r.body);
      }
    }
    switch (url.pathname) {
      case "/api/me":
        return json(200, { email: "e2e-user@aiconnect.test", role: "owner", organization: null });
      case "/api/projects":
        return json(200, { projects: o.projects ?? [PROJECT] });
      case "/api/integrations":
        return json(200, { integrations: o.integrations ?? [] });
      case "/api/keys":
        return json(200, { keys: o.keys ?? [] });
      case "/api/platform-credentials":
        return json(200, { credentials: [] });
      case "/api/subscription":
        return json(200, PRO);
      case "/api/prompt":
        return json(200, {
          response: "## Null check missing\nAdd a guard.\n```ts\nconst x = a?.b;\n```",
          model: "e2e-model", inputTokens: 10, outputTokens: 5, estimatedCostUsd: 0.0001, latencyMs: 100,
        });
      case "/health":
        return json(200, { status: "ok" });
      case "/version":
        return json(200, { service: "ai-connect-api", version: "0.0.0", commit: "abcdef1234", branch: "master" });
      default:
        return json(404, { error: "not_mocked", path: url.pathname });
    }
  });
  return { calls, errors };
}

test("Home checklist reflects real data and links to the next step", async ({ page }) => {
  const { errors } = await setup(page, { keys: [], integrations: [GH_INTEGRATION], projects: [{ ...PROJECT, provisioning_state: "not_started" }] });
  await page.goto("/app");
  const check = page.getByRole("region", { name: "Getting started" });
  await expect(check).toContainText("2 of 5 done");
  await check.getByRole("link", { name: "Add an AI provider key" }).click();
  await expect(page).toHaveURL(/\/app\/settings$/);
  expect(errors).toEqual([]);
});

test("Home checklist is hidden when every step is done", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("devos.matt.used", "1"));
  await setup(page, { keys: [{}], integrations: [GH_INTEGRATION], projects: [PROJECT] });
  await page.goto("/app");
  await expect(page.locator(".ws-tile").first()).toContainText("1");
  await expect(page.getByRole("region", { name: "Getting started" })).toHaveCount(0);
});

test("Usage shows totals, models and days, and switches range", async ({ page }) => {
  const { calls, errors } = await setup(page, {
    handlers: [
      [/^\/api\/usage$/, (url) => ({
        status: 200,
        body: {
          days: Number(url.searchParams.get("days")), since: "2026-11-21T00:00:00.000Z",
          totals: { requests: 3, errors: 1, input_tokens: 150, output_tokens: 30, cost_usd: 0.0015, avg_latency_ms: 367 },
          by_model: [
            { provider: "anthropic", model: "m1", requests: 2, errors: 0, input_tokens: 150, output_tokens: 30, cost_usd: 0.0015, avg_latency_ms: 500 },
            { provider: "openai", model: "m2", requests: 1, errors: 1, input_tokens: 0, output_tokens: 0, cost_usd: 0, avg_latency_ms: 100 },
          ],
          by_day: [{ day: "2026-12-20", requests: 1, cost_usd: 0.001 }, { day: "2026-12-21", requests: 2, cost_usd: 0.0005 }],
        },
      })],
    ],
  });
  await page.goto("/app/usage");
  await expect(page.locator(".usage__tiles .ws-tile").nth(0)).toContainText("3");
  await expect(page.locator(".usage__tiles .ws-tile").nth(0)).toContainText("1 failed");
  await expect(page.locator(".usage__tiles .ws-tile").nth(1)).toContainText("$0.0015");
  await expect(page.locator(".usage__table tbody tr")).toHaveCount(2);
  await expect(page.locator(".usage__days li")).toHaveCount(2);
  await page.getByRole("radio", { name: "7 days" }).click();
  await expect.poll(() => calls.filter((c) => c.path === "/api/usage").map((c) => c.search)).toEqual(["?days=30", "?days=7"]);
  expect(errors).toEqual([]);
});

test("Project detail: facts, timeline, health check and Matt context", async ({ page }) => {
  const { calls, errors } = await setup(page, {
    handlers: [
      [/^\/api\/projects\/[^/]+\/events$/, () => ({
        status: 200,
        body: { events: [
          { id: "e1", step_name: "github.create_repo", status: "succeeded", started_at: "2026-12-01T00:00:00Z", completed_at: "2026-12-01T00:00:02Z", error_message: null, created_at: "2026-12-01T00:00:00Z" },
          { id: "e2", step_name: "render.create_service", status: "failed", started_at: "2026-12-01T00:00:03Z", completed_at: "2026-12-01T00:00:04Z", error_message: "Render API returned 402", created_at: "2026-12-01T00:00:03Z" },
        ] },
      })],
      [/^\/api\/projects\/[^/]+\/health$/, () => ({
        status: 200,
        body: { url: PROJECT.deployed_url, state: "up", http_status: 200, latency_ms: 120, checked_at: "2026-12-21T12:00:00Z" },
      })],
      [/^\/api\/projects\/[^/]+$/, () => ({ status: 200, body: { project: PROJECT } })],
    ],
  });
  await page.goto("/app/deploy");
  await page.locator(".deploy__item").first().getByRole("link", { name: "Alpha", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/app/projects/${PROJECT.id}$`));
  await expect(page.getByRole("heading", { name: "Alpha", level: 2 })).toBeVisible();
  await expect(page.locator(".timeline__item")).toHaveCount(2);
  await expect(page.locator(".timeline__item").nth(0)).toContainText("2.0 s");
  await expect(page.locator(".timeline__item").nth(1)).toContainText("Render API returned 402");
  await page.getByRole("button", { name: "Check now" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Up — HTTP 200 in 120 ms" })).toBeVisible();
  await page.getByRole("button", { name: "Ask Matt" }).click();
  const matt = page.getByRole("complementary", { name: "Matt" });
  await matt.getByRole("textbox", { name: "Message Matt" }).fill("why did it fail?");
  await matt.getByRole("button", { name: "Send" }).click();
  await expect(matt.getByText("Add a guard.", { exact: false })).toBeVisible();
  const sent = calls.find((c) => c.path === "/api/prompt")!.body as { prompt: string };
  expect(sent.prompt).toContain('Page context: project "Alpha" — state: Provisioned; template: Next.js; deployed at https://alpha.example.test');
  expect(errors).toEqual([]);
});

test("Unknown project id shows not found", async ({ page }) => {
  await setup(page, { handlers: [[/^\/api\/projects\/[^/]+$/, () => ({ status: 404, body: { error: "project_not_found" } })]] });
  await page.goto("/app/projects/33333333-3333-4333-8333-333333333333");
  await expect(page.getByRole("heading", { name: "Project not found" })).toBeVisible();
});

test("Command palette: Ctrl+K, filter, Enter navigates; button opens it too", async ({ page }) => {
  await setup(page);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "DevOS workspace" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Command palette" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox", { name: "Command" }).fill("billing");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/app\/billing$/);
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Open command palette" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox", { name: "Command" }).fill("review");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Matt" }).getByRole("radio", { name: "Review code" })).toHaveAttribute("aria-checked", "true");
});

test("Light-mode OS still gets dark cards", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "light", viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  await setup(page);
  await page.goto("/app/billing");
  const card = page.locator(".ai-card").first();
  await expect(card).toBeVisible();
  const bg = await card.evaluate((el) => getComputedStyle(el).backgroundColor);
  const [r, g, b] = (bg.match(/\d+/g) ?? []).map(Number) as [number, number, number];
  expect(r + g + b).toBeLessThan(200); // dark, not the light #f…f
  await ctx.close();
});

test("Status page: API up with versions; API down says so", async ({ page }) => {
  await setup(page, { signedIn: false });
  await page.goto("/status");
  await expect(page.getByRole("heading", { name: "All systems operational" })).toBeVisible();
  await expect(page.locator(".status__versions")).toContainText("0.0.0 · master @ abcdef1");
  await expect(page.locator(".status__versions")).toContainText("e2e @ e2e");
  await page.unroute(`${API}/**`);
  await page.route(`${API}/**`, (r) => r.fulfill({ status: 503, body: "" }));
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("heading", { name: "API unreachable" })).toBeVisible();
  await expect(page.locator(".status__list")).toContainText("Down · HTTP 503");
});

test("Matt reply becomes a GitHub issue in a chosen repo", async ({ page }) => {
  const { calls, errors } = await setup(page, {
    integrations: [GH_INTEGRATION],
    handlers: [
      [/\/github\/repositories$/, () => ({ status: 200, body: { repositories: [
        { id: 1, name: "app", full_name: "acme-test/app", private: true, html_url: "https://github.com/acme-test/app", default_branch: "main", description: null },
        { id: 2, name: "web", full_name: "acme-test/web", private: false, html_url: "https://github.com/acme-test/web", default_branch: "main", description: null },
      ] } })],
      [/\/github\/issues$/, () => ({ status: 201, body: { number: 42, html_url: "https://github.com/acme-test/web/issues/42" } })],
    ],
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Ask Matt" }).click();
  const matt = page.getByRole("complementary", { name: "Matt" });
  await matt.getByRole("textbox", { name: "Message Matt" }).fill("review this");
  await matt.getByRole("button", { name: "Send" }).click();
  await matt.getByRole("button", { name: "Create GitHub issue" }).click();
  await expect(matt.getByRole("textbox", { name: "Issue title" })).toHaveValue("Null check missing");
  await expect(matt.getByRole("button", { name: "Create issue" })).toBeDisabled();
  await matt.getByRole("combobox", { name: "Repository for the issue" }).selectOption("acme-test/web");
  await matt.getByRole("button", { name: "Create issue" }).click();
  await expect(matt.getByRole("link", { name: "issue #42 ↗" })).toHaveAttribute("href", "https://github.com/acme-test/web/issues/42");
  const post = calls.find((c) => c.path.endsWith("/github/issues"))!;
  expect(post.method).toBe("POST");
  expect(post.body).toMatchObject({ owner: "acme-test", repo: "web", title: "Null check missing" });
  expect((post.body as { body: string }).body).toContain("Drafted with Matt in DevOS");
  expect(errors).toEqual([]);
});

test("Without a GitHub integration, Matt offers no issue button and Code links to Integrations", async ({ page }) => {
  await setup(page, { integrations: [] });
  await page.goto("/app/code");
  await page.getByRole("button", { name: "Open from GitHub" }).click();
  await page.getByRole("region", { name: "Open from GitHub" }).getByRole("link", { name: "Connect GitHub" }).click();
  await expect(page).toHaveURL(/\/app\/integrations$/);
  await page.getByRole("button", { name: "Ask Matt" }).click();
  const matt = page.getByRole("complementary", { name: "Matt" });
  await matt.getByRole("textbox", { name: "Message Matt" }).fill("hi");
  await matt.getByRole("button", { name: "Send" }).click();
  await expect(matt.getByRole("button", { name: "Copy" })).toBeVisible();
  await expect(matt.getByRole("button", { name: "Create GitHub issue" })).toHaveCount(0);
});

test("Code: open a file from GitHub, then Matt sees where it came from", async ({ page }) => {
  const { calls, errors } = await setup(page, {
    integrations: [GH_INTEGRATION],
    handlers: [
      [/\/github\/repositories$/, () => ({ status: 200, body: { repositories: [
        { id: 2, name: "web", full_name: "acme-test/web", private: false, html_url: "https://github.com/acme-test/web", default_branch: "main", description: null },
      ] } })],
      [/\/github\/contents$/, (url) => {
        const path = url.searchParams.get("path");
        if (path === "") return { status: 200, body: { type: "dir", entries: [
          { name: "src", path: "src", type: "dir", size: 0 },
          { name: "README.md", path: "README.md", type: "file", size: 120 },
        ] } };
        if (path === "src") return { status: 200, body: { type: "dir", entries: [
          { name: "util.py", path: "src/util.py", type: "file", size: 40 },
        ] } };
        return { status: 200, body: { type: "file", path: "src/util.py", size: 40, sha: "s", content: "def add(a, b):\n    return a + b\n" } };
      }],
    ],
  });
  await page.goto("/app/code");
  await page.getByRole("button", { name: "Open from GitHub" }).click();
  const opener = page.getByRole("region", { name: "Open from GitHub" });
  await opener.getByRole("combobox", { name: "Repository" }).selectOption("acme-test/web");
  await opener.getByRole("button", { name: "📁 src/" }).click();
  await opener.getByRole("button", { name: "util.py" }).click();
  await expect(opener).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "File name" })).toHaveValue("src/util.py");
  await expect(page.getByRole("combobox", { name: "Language" })).toHaveValue("python");
  await expect(page.getByText("Opened from acme-test/web@main.", { exact: false })).toBeVisible();
  await expect(page.getByTestId("code-editor").locator(".view-lines")).toContainText("return a + b", { timeout: 15_000 });
  const reads = calls.filter((c) => c.path.endsWith("/github/contents")).map((c) => new URLSearchParams(c.search).get("path"));
  expect(reads).toEqual(["", "src", "src/util.py"]);
  await page.getByRole("button", { name: "Review with Matt" }).click();
  await expect(page.getByRole("complementary", { name: "Matt" }).getByRole("textbox", { name: "Message Matt" })).toHaveValue(
    /^File: src\/util\.py from acme-test\/web@main \(python\)\n\ndef add/,
  );
  expect(errors).toEqual([]);
});
