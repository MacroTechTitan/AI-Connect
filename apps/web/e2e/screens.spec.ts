import { test } from "@playwright/test";

// Not part of the golden path: run with SCREENS=1 to capture review shots.
test.skip(!process.env.SCREENS, "screenshots only on demand");

const API = "https://api.e2e.test";

test.use({ colorScheme: "dark" });

test("workspace screenshots", async ({ page }, info) => {
  await page.addInitScript(() => window.localStorage.setItem("e2e.auth", "1"));
  await page.route(`${API}/**`, (route) => {
    const p = new URL(route.request().url()).pathname;
    const body: Record<string, unknown> =
      p === "/api/me" ? { role: "owner", organization: null }
      : p === "/api/projects" ? { projects: [
          { id: "p1", name: "Alpha", slug: "alpha", description: null, provisioning_state: "provisioned", template_choice: "nextjs", subdomain: "alpha.example.test", deployed_url: "https://alpha.example.test", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-02T00:00:00Z" },
          { id: "p2", name: "Beta", slug: "beta", description: null, provisioning_state: "failed", template_choice: "html-js", subdomain: null, deployed_url: null, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-03T00:00:00Z" },
        ] }
      : p === "/api/integrations" ? { integrations: [{ id: "i1", integration_type: "github", status: "validated", config: {}, include_in_projects: false, last_validated_at: null, validation_error: null, created_at: "2026-12-01T00:00:00Z" }] }
      : p === "/api/subscription" ? { tier: "pro", status: "active", current_period_end: null, cancel_at_period_end: false, is_grandfathered: true, has_stripe_customer: false }
      : p === "/api/prompt" ? { response: "Finding (warning): line 1 has no null check on `a`.\nSuggested fix: `const x = a?.b;`", model: "e2e-model", inputTokens: 120, outputTokens: 30, estimatedCostUsd: 0.0012, latencyMs: 850 }
      : { keys: [], credentials: [] };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  const dir = "/home/claude/ai-connect/.scratch/";
  await page.goto("/app");
  await page.getByRole("heading", { name: "DevOS workspace" }).waitFor();
  await page.screenshot({ path: `${dir}${info.project.name}-home.png` });
  await page.goto("/app/billing");
  await page.getByText("You have Pro access (grandfathered)").waitFor();
  await page.screenshot({ path: `${dir}${info.project.name}-billing.png` });
  await page.goto("/app/projects");
  await page.getByRole("button", { name: "Ask Matt" }).click();
  await page.getByRole("radio", { name: "Review code" }).click();
  await page.getByRole("textbox", { name: "Message Matt" }).fill("const x = a.b;");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByText("120 in / 30 out").waitFor();
  await page.screenshot({ path: `${dir}${info.project.name}-matt.png` });
  await page.getByRole("button", { name: "Close Matt" }).last().click();
  await page.goto("/app/deploy");
  await page.locator(".deploy__item").first().waitFor();
  await page.screenshot({ path: `${dir}${info.project.name}-deploy.png` });
  await page.goto("/app/integrations");
  await page.locator(".catalog__card").first().waitFor();
  await page.screenshot({ path: `${dir}${info.project.name}-integrations.png` });
  await page.goto("/app/code");
  await page.getByTestId("code-editor").locator(".monaco-editor").click();
  await page.keyboard.type("export function total(items) {\n  return items.reduce((s, i) => s + i.price, 0);\n}");
  await page.getByRole("button", { name: "Review with Matt" }).click();
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByText("120 in / 30 out").waitFor();
  await page.screenshot({ path: `${dir}${info.project.name}-code.png` });
});
