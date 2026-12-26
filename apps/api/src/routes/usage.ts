import { and, gte, sql } from "drizzle-orm";
import type { Express, Request, Response } from "express";

import { getDb } from "../db/client.js";
import { prompts } from "../db/schema.js";
import { orgScopeFilter, type AuthedUserContext } from "../lib/orgScope.js";
import {
  requireAuth,
  requireHydratedUser,
} from "../middleware/requireAuth.js";

// GET /api/usage?days=30 — prompt usage for the caller's organization over
// the last N days (1-90, default 30), from the prompts table that
// /api/prompt writes on every call. Aggregates only: no prompt or response
// text is stored there, and none is returned here.
// The query, separated from the handler so it can be tested against a real
// Postgres (PGlite) with the production migrations.
export async function queryUsage(
  db: Pick<ReturnType<typeof getDb>, "select">,
  ctx: AuthedUserContext,
  days: number,
  now: Date = new Date(),
) {
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const where = and(orgScopeFilter(prompts, ctx), gte(prompts.createdAt, since));

  const cost = sql<string>`coalesce(sum(${prompts.estimatedCostUsd}), 0)`;
  const fields = {
    requests: sql<number>`count(*)::int`,
    errors: sql<number>`count(*) filter (where ${prompts.status} <> 'success')::int`,
    input_tokens: sql<number>`coalesce(sum(${prompts.inputTokens}), 0)::int`,
    output_tokens: sql<number>`coalesce(sum(${prompts.outputTokens}), 0)::int`,
    cost_usd: cost,
    avg_latency_ms: sql<number>`coalesce(round(avg(${prompts.latencyMs})), 0)::int`,
  };

  const [totals] = await db.select(fields).from(prompts).where(where);

  const byModel = await db
    .select({ provider: prompts.provider, model: prompts.model, ...fields })
    .from(prompts)
    .where(where)
    .groupBy(prompts.provider, prompts.model)
    .orderBy(sql`count(*) desc`)
    .limit(50);

  const day = sql<string>`to_char(date_trunc('day', ${prompts.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`;
  const byDay = await db
    .select({ day, requests: fields.requests, cost_usd: cost })
    .from(prompts)
    .where(where)
    .groupBy(day)
    .orderBy(day);

  const num = (v: string | number | null | undefined) => Number(v ?? 0);
  return {
    days,
    since: since.toISOString(),
    totals: totals
      ? { ...totals, cost_usd: num(totals.cost_usd) }
      : { requests: 0, errors: 0, input_tokens: 0, output_tokens: 0, cost_usd: 0, avg_latency_ms: 0 },
    by_model: byModel.map((r) => ({ ...r, cost_usd: num(r.cost_usd) })),
    by_day: byDay.map((r) => ({ ...r, cost_usd: num(r.cost_usd) })),
  };
}

async function handleUsage(req: Request, res: Response): Promise<void> {
  const raw = Number(req.query.days ?? 30);
  const days = Number.isFinite(raw) ? Math.min(90, Math.max(1, Math.floor(raw))) : 30;
  res.status(200).json(await queryUsage(getDb(), req.user!, days));
}

export function registerUsageRoutes(app: Express): void {
  app.get("/api/usage", requireAuth, requireHydratedUser, handleUsage);
}
