// Runs the /api/usage query against a real Postgres (PGlite, in memory) with
// every production migration applied. Test data is created here and lives
// only in that in-memory database.
//   pnpm --filter @ai-connect/api build && pnpm --filter @ai-connect/api test:db
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { queryUsage } from "../dist/routes/usage.js";

const dir = fileURLToPath(new URL("../drizzle/", import.meta.url));
const pg = new PGlite();
for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  for (const stmt of readFileSync(dir + f, "utf8").split("--> statement-breakpoint")) {
    if (stmt.trim()) await pg.exec(stmt);
  }
}
const db = drizzle(pg);

const orgA = "00000000-0000-4000-8000-00000000000a";
const orgB = "00000000-0000-4000-8000-00000000000b";
const user = "00000000-0000-4000-8000-000000000001";
await pg.exec(`
  insert into users (id, email) values ('${user}', 't@test.invalid');
  insert into organizations (id, name, slug, created_by_user_id)
    values ('${orgA}', 'A', 'a', '${user}'), ('${orgB}', 'B', 'b', '${user}');
`);
const now = new Date("2026-12-21T12:00:00Z");
const ins = (org, model, status, inTok, outTok, cost, latency, at) =>
  pg.query(
    `insert into prompts (user_id, organization_id, provider, model, prompt_text_fingerprint, prompt_text_length, input_tokens, output_tokens, estimated_cost_usd, latency_ms, status, created_at)
     values ($1,$2,'anthropic',$3,'fp',10,$4,$5,$6,$7,$8,$9)`,
    [user, org, model, inTok, outTok, cost, latency, status, at],
  );
await ins(orgA, "m1", "success", 100, 20, "0.0010", 400, "2026-12-20T10:00:00Z");
await ins(orgA, "m1", "success", 50, 10, "0.0005", 600, "2026-12-21T09:00:00Z");
await ins(orgA, "m2", "error", null, null, null, 100, "2026-12-21T10:00:00Z");
await ins(orgA, "m1", "success", 999, 999, "9.0000", 999, "2026-10-01T00:00:00Z"); // outside 30 days
await ins(orgB, "m1", "success", 777, 777, "7.0000", 777, "2026-12-21T10:00:00Z"); // other org

const ctx = { userId: user, organizationId: orgA, role: "owner", email: "t@test.invalid" };
const u = await queryUsage(db, ctx, 30, now);

assert.equal(u.days, 30);
assert.deepEqual(u.totals, {
  requests: 3, errors: 1, input_tokens: 150, output_tokens: 30, cost_usd: 0.0015, avg_latency_ms: 367,
});
assert.deepEqual(
  u.by_model.map((r) => [r.model, r.requests, r.errors, r.cost_usd]),
  [["m1", 2, 0, 0.0015], ["m2", 1, 1, 0]],
);
assert.deepEqual(u.by_day.map((r) => [r.day, r.requests, r.cost_usd]), [
  ["2026-12-20", 1, 0.001],
  ["2026-12-21", 2, 0.0005],
]);

const empty = await queryUsage(db, { ...ctx, organizationId: "00000000-0000-4000-8000-0000000000ff" }, 7, now);
assert.equal(empty.totals.requests, 0);
assert.equal(empty.totals.cost_usd, 0);
assert.deepEqual(empty.by_model, []);

console.log("usage query: all assertions passed");
