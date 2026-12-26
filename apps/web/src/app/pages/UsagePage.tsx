import { useEffect, useState } from "react";

import { SessionExpiredNotice } from "../../components/SessionExpiredNotice";
import { authedFetch, isSessionExpired, type GetAccessToken } from "../../lib/api";
import { formatCost } from "../panels";

interface Totals {
  requests: number;
  errors: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  avg_latency_ms: number;
}

interface Usage {
  days: number;
  since: string;
  totals: Totals;
  by_model: (Totals & { provider: string; model: string })[];
  by_day: { day: string; requests: number; cost_usd: number }[];
}

const RANGES = [7, 30, 90];

const fmt = (n: number) => n.toLocaleString();

// Usage & cost for the organization, from GET /api/usage (aggregates of the
// prompts log that every /api/prompt call writes, Matt included). Costs are
// AI Connect's estimates from its pricing table; your provider's bill is the
// source of truth.
export function UsagePage({ getAccessTokenSilently }: { getAccessTokenSilently: GetAccessToken }) {
  const [days, setDays] = useState(30);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setUsage(null);
    setError(null);
    (async () => {
      try {
        const res = await authedFetch(`/api/usage?days=${days}`, {}, getAccessTokenSilently);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as Usage;
        if (!cancelled) setUsage(body);
      } catch (err) {
        if (cancelled) return;
        if (isSessionExpired(err)) setSessionExpired(true);
        else setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [days, getAccessTokenSilently]);

  if (sessionExpired) return <SessionExpiredNotice />;

  const maxDayCost = usage ? Math.max(0, ...usage.by_day.map((d) => d.requests)) : 0;

  return (
    <section className="usage">
      <div className="usage__head">
        <h2>Usage</h2>
        <div className="usage__ranges" role="radiogroup" aria-label="Range">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={days === r}
              className={days === r ? "is-on" : undefined}
              onClick={() => setDays(r)}
            >
              {r} days
            </button>
          ))}
        </div>
      </div>
      <p className="usage__note">
        Every prompt sent through AI Connect, Matt included, on your own provider keys. Costs are
        estimates from AI Connect&apos;s pricing table; your provider&apos;s invoice is the source of truth.
      </p>
      {error ? <p className="error">Couldn&apos;t load usage: {error}</p> : null}
      {!usage && !error ? <p>Loading usage…</p> : null}
      {usage ? (
        <>
          <div className="ws-home__grid usage__tiles">
            <div className="ws-tile">
              <span className="ws-tile__label">Requests</span>
              <span className="ws-tile__value">{fmt(usage.totals.requests)}</span>
              <span className="usage__sub">{fmt(usage.totals.errors)} failed</span>
            </div>
            <div className="ws-tile">
              <span className="ws-tile__label">Estimated cost</span>
              <span className="ws-tile__value">{formatCost(usage.totals.cost_usd)}</span>
            </div>
            <div className="ws-tile">
              <span className="ws-tile__label">Tokens</span>
              <span className="ws-tile__value">{fmt(usage.totals.input_tokens + usage.totals.output_tokens)}</span>
              <span className="usage__sub">
                {fmt(usage.totals.input_tokens)} in / {fmt(usage.totals.output_tokens)} out
              </span>
            </div>
            <div className="ws-tile">
              <span className="ws-tile__label">Avg latency</span>
              <span className="ws-tile__value">{fmt(usage.totals.avg_latency_ms)} ms</span>
            </div>
          </div>

          {usage.totals.requests === 0 ? (
            <p className="usage__empty">No prompts in the last {usage.days} days.</p>
          ) : (
            <>
              <h3>By model</h3>
              <div className="usage__tablewrap">
                <table className="usage__table">
                  <thead>
                    <tr>
                      <th scope="col">Model</th>
                      <th scope="col">Requests</th>
                      <th scope="col">Failed</th>
                      <th scope="col">Tokens in / out</th>
                      <th scope="col">Est. cost</th>
                      <th scope="col">Avg latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.by_model.map((m) => (
                      <tr key={`${m.provider}/${m.model}`}>
                        <td>
                          <span className="usage__prov">{m.provider}</span> {m.model}
                        </td>
                        <td>{fmt(m.requests)}</td>
                        <td>{fmt(m.errors)}</td>
                        <td>
                          {fmt(m.input_tokens)} / {fmt(m.output_tokens)}
                        </td>
                        <td>{formatCost(m.cost_usd)}</td>
                        <td>{fmt(m.avg_latency_ms)} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3>By day (UTC)</h3>
              <ul className="usage__days">
                {usage.by_day.map((d) => (
                  <li key={d.day}>
                    <span className="usage__day">{d.day}</span>
                    <span className="usage__bar" aria-hidden="true">
                      <span style={{ width: `${maxDayCost ? Math.max(2, (d.requests / maxDayCost) * 100) : 0}%` }} />
                    </span>
                    <span className="usage__daynum">
                      {fmt(d.requests)} · {formatCost(d.cost_usd)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : null}
    </section>
  );
}
