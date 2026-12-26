import { expect, test, type Page, type Route } from "@playwright/test";

// Golden-path suite for the Sprint 10.1 DevOS workspace. Runs against the
// e2e build (vite.e2e.config.ts): Auth0 is stubbed, and every API call to
// https://api.e2e.test is answered here with test fixtures. Fixture values
// exist only in this file and never reach a real database.

const API = "https://api.e2e.test";

type Sub = {
  tier: "free" | "pro";
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  is_grandfathered: boolean;
  has_stripe_customer: boolean;
};

const GRANDFATHERED_PRO: Sub = {
  tier: "pro",
  status: "active",
  current_period_end: null,
  cancel_at_period_end: false,
  is_grandfathered: true,
  has_stripe_customer: false,
};

const FREE: Sub = { ...GRANDFATHERED_PRO, tier: "free", is_grandfathered: false };

type Handler = (url: URL, method: string, body: unknown) => { status: number; body: unknown };

interface ApiOptions {
  // Checked first, in order; the first matching pattern answers.
  handlers?: [RegExp, Handler][];
  keys?: unknown[];
  subscription?: Sub | { status: number; body: unknown };
  prompt?: { status: number; body: unknown };
  projects?: unknown[];
  integrations?: unknown[];
}

async function mockApi(page: Page, opts: ApiOptions = {}) {
  const prompts: unknown[] = [];
  const calls: { method: string; path: string; search: string; body: unknown }[] = [];
  await page.route(`${API}/**`, async (route: Route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const reqBody = route.request().postDataJSON() as unknown;
    calls.push({ method, path: url.pathname, search: url.search, body: reqBody });
    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    for (const [re, h] of opts.handlers ?? []) {
      if (re.test(url.pathname)) {
        const r = h(url, method, reqBody);
        return json(r.status, r.body);
      }
    }
    switch (url.pathname) {
      case "/api/me":
        return json(200, {
          id: "00000000-0000-4000-8000-000000000001",
          email: "e2e-user@aiconnect.test",
          role: "owner",
          organization: { id: "org-e2e", name: "E2E Org", slug: "e2e-org" },
        });
      case "/api/projects":
        return json(200, { projects: opts.projects ?? [{}, {}] });
      case "/api/integrations":
        return json(200, { integrations: opts.integrations ?? [{}] });
      case "/api/keys":
        return json(200, { keys: opts.keys ?? [] });
      case "/api/platform-credentials":
        return json(200, { credentials: [] });
      case "/api/subscription": {
        const s = opts.subscription ?? GRANDFATHERED_PRO;
        if ("tier" in s) return json(200, s);
        return json(s.status, s.body);
      }
      case "/api/prompt": {
        prompts.push(route.request().postDataJSON());
        const p = opts.prompt ?? {
          status: 200,
          body: {
            response: "Finding (warning): line 1 has no null check.",
            model: "e2e-model",
            inputTokens: 120,
            outputTokens: 30,
            estimatedCostUsd: 0.0012,
            latencyMs: 850,
          },
        };
        return json(p.status, p.body);
      }
      default:
        return json(404, { error: "not_mocked", path: url.pathname });
    }
  });
  return { prompts, calls };
}

async function signIn(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem("e2e.auth", "1"));
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.describe("signed out", () => {
  test("landing page shows Sign in and starts login toward /app", async ({ page }) => {
    const errors = collectErrors(page);
    await mockApi(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "AI Connect", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Sign in" }).click();
    const logins = await page.evaluate(() => window.__e2eLogins);
    expect(logins).toEqual([{ appState: { returnTo: "/app" } }]);
    expect(errors).toEqual([]);
  });

  test("a workspace deep link sends you to login and back to the same path", async ({ page }) => {
    await mockApi(page);
    await page.goto("/app/billing?result=success");
    await expect(page.getByText("Redirecting to sign in…")).toBeVisible();
    const logins = await page.evaluate(() => window.__e2eLogins);
    expect(logins).toEqual([{ appState: { returnTo: "/app/billing?result=success" } }]);
  });

  test("/help and /ui load without Auth0", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/help");
    await expect(page.locator("body")).not.toContainText("Page not found");
    await page.goto("/ui");
    await expect(page.locator("body")).not.toContainText("Page not found");
    expect(errors).toEqual([]);
  });

  test("Help Center opens the Meet Matt article", async ({ page }) => {
    await page.goto("/help#meet-matt");
    await expect(page.getByRole("heading", { name: "Meet Matt", level: 1 })).toBeVisible();
    await expect(page.getByText("maximus-code-review")).toBeVisible();
  });

  test("unknown paths show the in-app 404", async ({ page }) => {
    await page.goto("/definitely/not/a/page");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
  });
});

test.describe("signed in", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test("/ redirects to the workspace home with real counts", async ({ page }) => {
    const errors = collectErrors(page);
    await mockApi(page, { projects: [{}, {}], integrations: [{}] });
    await page.goto("/");
    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole("heading", { name: "DevOS workspace" })).toBeVisible();
    const tiles = page.locator(".ws-tile");
    await expect(tiles.nth(0)).toContainText("2");
    await expect(tiles.nth(1)).toContainText("1");
    await expect(tiles.nth(2)).toContainText("Pro");
    expect(errors).toEqual([]);
  });

  for (const [label, path, heading, level] of [
    ["Projects", "/app/projects", "Projects", 3],
    ["Integrations", "/app/integrations", "Integrations", 3],
    ["Settings", "/app/settings", "Settings", 2],
    ["Billing", "/app/billing", "Billing", 2],
  ] as const) {
    test(`nav to ${label}, then a direct load of ${path}`, async ({ page }) => {
      const errors = collectErrors(page);
      await mockApi(page);
      await page.goto("/app");
      await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { name: heading, level })).toHaveCount(1);
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading, level })).toHaveCount(1);
      expect(errors).toEqual([]);
    });
  }

  test("Stripe return path /settings/billing forwards with its query", async ({ page }) => {
    await mockApi(page);
    await page.goto("/settings/billing?result=canceled");
    await expect(page).toHaveURL(/\/app\/billing\?result=canceled$/);
    await expect(page.getByRole("heading", { name: "Billing", level: 2 })).toBeVisible();
  });

  test("GitHub install error return shows the reason and cleans the URL", async ({ page }) => {
    await mockApi(page);
    await page.goto("/settings/integrations?github_error=invalid_state");
    await expect(page.getByText("GitHub install failed: invalid_state")).toBeVisible();
    await expect(page).toHaveURL(/\/app\/integrations$/);
  });

  test("Pro billing shows the plan and no pricing table", async ({ page }) => {
    await mockApi(page, { subscription: GRANDFATHERED_PRO });
    await page.goto("/app/billing");
    await expect(page.getByText("You have Pro access (grandfathered)")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pricing" })).toHaveCount(0);
  });

  test("Free billing shows the pricing table", async ({ page }) => {
    await mockApi(page, { subscription: FREE });
    await page.goto("/app/billing");
    await expect(page.getByText("You're on the Free plan")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pricing" })).toBeVisible();
  });

  test("a failed subscription load shows the reason and Retry, not pricing", async ({ page }) => {
    await mockApi(page, {
      subscription: {
        status: 500,
        body: { error: "no_subscription_row", message: "Subscription bootstrap failed." },
      },
    });
    await page.goto("/app/billing");
    await expect(
      page.getByText("Couldn't load your subscription: Subscription bootstrap failed. (HTTP 500)"),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pricing" })).toHaveCount(0);
  });

  test("Matt reviews code with the user's key and shows cost", async ({ page }) => {
    const errors = collectErrors(page);
    const { prompts } = await mockApi(page);
    await page.goto("/app/projects");
    await page.getByRole("button", { name: "Ask Matt" }).click();
    const matt = page.getByRole("complementary", { name: "Matt" });
    await expect(matt).toBeVisible();
    await matt.getByRole("radio", { name: "Review code" }).click();
    await matt.getByRole("textbox", { name: "Message Matt" }).fill("const x = a.b;");
    await matt.getByRole("button", { name: "Send" }).click();
    await expect(matt.getByText("Finding (warning): line 1 has no null check.")).toBeVisible();
    await expect(matt.getByText("120 in / 30 out")).toBeVisible();
    expect(prompts).toHaveLength(1);
    const sent = (prompts[0] as { prompt: string }).prompt;
    expect(sent).toContain("maximus-code-review");
    expect(sent).toContain("The user is on the Projects page.");
    expect(sent).toContain("const x = a.b;");
    // Primary action stays reachable.
    await expect(matt.getByRole("button", { name: "Send" })).toBeInViewport();
    await matt.getByRole("button", { name: "Close Matt" }).click();
    await expect(matt).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("Matt without a provider key links to Settings", async ({ page }) => {
    await mockApi(page, { prompt: { status: 400, body: { error: "no_provider_key" } } });
    await page.goto("/app");
    await page.getByRole("button", { name: "Ask Matt" }).click();
    const matt = page.getByRole("complementary", { name: "Matt" });
    await matt.getByRole("textbox", { name: "Message Matt" }).fill("hello");
    await matt.getByRole("button", { name: "Send" }).click();
    await matt.getByRole("link", { name: "Add an AI key in Settings →" }).click();
    await expect(page).toHaveURL(/\/app\/settings$/);
  });

  test("Code: Matt reviews the editor content and its fix can be inserted", async ({ page }, info) => {
    const errors = collectErrors(page);
    const { prompts } = await mockApi(page, {
      prompt: {
        status: 200,
        body: {
          response: "Null check missing.\n```ts\nconst x = a?.b;\n```",
          model: "e2e-model",
          inputTokens: 90,
          outputTokens: 20,
          estimatedCostUsd: 0.001,
          latencyMs: 500,
        },
      },
    });
    await page.goto("/app/code");
    const review = page.getByRole("button", { name: "Review with Matt" });
    await expect(review).toBeDisabled();
    await page.getByRole("textbox", { name: "File name" }).fill("util.ts");
    const editor = page.getByTestId("code-editor").locator(".monaco-editor");
    await expect(editor).toBeVisible({ timeout: 15_000 });
    await editor.click();
    await page.keyboard.type("const x = a.b;");
    await expect(review).toBeEnabled();
    await review.click();
    const matt = page.getByRole("complementary", { name: "Matt" });
    await expect(matt.getByRole("radio", { name: "Review code" })).toHaveAttribute("aria-checked", "true");
    await expect(matt.getByRole("textbox", { name: "Message Matt" })).toHaveValue(
      "File: util.ts (typescript)\n\nconst x = a.b;",
    );
    expect(prompts).toHaveLength(0); // prefilled, not sent
    await matt.getByRole("button", { name: "Send" }).click();
    await expect(matt.getByText("Null check missing.", { exact: false })).toBeVisible();
    expect((prompts[0] as { prompt: string }).prompt).toContain("maximus-code-review");
    if (info.project.name === "desktop") {
      // Wide screens keep the editor usable beside Matt: select all, replace.
      await editor.click();
      await page.keyboard.press("ControlOrMeta+A");
    }
    await matt.getByRole("button", { name: "Insert into editor" }).click();
    if (info.project.name === "mobile") await expect(matt).toHaveCount(0);
    await expect(page.getByTestId("code-editor").locator(".view-lines")).toContainText("const x = a?.b;");
    // Content survives a page switch (memory only).
    await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Deploy" }).click();
    await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Code" }).click();
    await expect(page.getByTestId("code-editor").locator(".view-lines")).toContainText("const x = a?.b;", { timeout: 15_000 });
    expect(errors).toEqual([]);
  });

  test("Deploy lists projects with their real state and live URL", async ({ page }) => {
    await mockApi(page, {
      projects: [
        {
          id: "p1", name: "Alpha", slug: "alpha", description: null,
          provisioning_state: "provisioned", template_choice: "nextjs",
          subdomain: "alpha.example.test", deployed_url: "https://alpha.example.test",
          created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-02T00:00:00Z",
        },
        {
          id: "p2", name: "Beta", slug: "beta", description: null,
          provisioning_state: "failed", template_choice: "html-js",
          subdomain: null, deployed_url: null,
          created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-03T00:00:00Z",
        },
      ],
    });
    await page.goto("/app/deploy");
    await expect(page.getByRole("heading", { name: "Deploy", level: 2 })).toBeVisible();
    const items = page.locator(".deploy__item");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("Alpha");
    await expect(items.nth(0)).toContainText("Provisioned");
    await expect(items.nth(0)).toContainText("Next.js");
    await expect(items.nth(0).getByRole("link", { name: "https://alpha.example.test ↗" })).toHaveAttribute("href", "https://alpha.example.test");
    await expect(items.nth(1)).toContainText("Failed");
    await expect(items.nth(1).locator(".deploy__url")).toHaveCount(0);
  });

  test("Deploy with no projects points to Projects", async ({ page }) => {
    await mockApi(page, { projects: [] });
    await page.goto("/app/deploy");
    await page.getByRole("link", { name: "Create one" }).click();
    await expect(page).toHaveURL(/\/app\/projects$/);
  });

  test("Integrations catalog shows real connectors and Set up preselects the type", async ({ page }) => {
    await mockApi(page, {
      subscription: FREE,
      integrations: [{ id: "i1", integration_type: "sendgrid", status: "validated", config: {}, include_in_projects: false, last_validated_at: null, validation_error: null, created_at: "2026-12-01T00:00:00Z" }],
    });
    await page.goto("/app/integrations");
    const catalog = page.getByRole("region", { name: "Integration catalog" });
    await expect(catalog.locator(".catalog__card")).toHaveCount(8);
    const sendgrid = catalog.locator('.catalog__card[data-type="sendgrid"]');
    await expect(sendgrid).toContainText("Connected");
    await expect(sendgrid.getByRole("button")).toHaveCount(0);
    const github = catalog.locator('.catalog__card[data-type="github"]');
    await expect(github).toContainText("Pro");
    const wordpress = catalog.locator('.catalog__card[data-type="wordpress"]');
    await expect(wordpress).not.toContainText("Pro");
    await wordpress.getByRole("button", { name: "Set up" }).click();
    await expect(page.locator("#add-integration select").first()).toHaveValue("wordpress");
    await expect(page.locator("#add-integration")).toBeInViewport();
  });
});

