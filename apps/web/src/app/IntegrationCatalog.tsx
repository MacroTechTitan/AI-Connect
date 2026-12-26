import { useEffect, useState } from "react";

import type { GetAccessToken } from "../lib/api";
import { fetchSubscription } from "../lib/subscription";
import type { IntegrationType } from "./panels";

// Every connector AI Connect actually supports (the integrations table CHECK
// constraint), grouped for browsing. Nothing listed here is aspirational.
interface CatalogEntry {
  type: IntegrationType;
  name: string;
  category: string;
  blurb: string;
  localOnly?: boolean;
}

export const CATALOG: CatalogEntry[] = [
  { type: "github", name: "GitHub", category: "Code", blurb: "Repos, issues and pull requests through the AI Connect GitHub App." },
  { type: "stripe", name: "Stripe Connect", category: "Payments", blurb: "Express accounts and onboarding for your projects." },
  { type: "auth0", name: "Auth0", category: "Auth", blurb: "Applications and callback URLs on your tenant." },
  { type: "sendgrid", name: "SendGrid", category: "Email", blurb: "Transactional email for your projects." },
  { type: "wordpress", name: "WordPress", category: "CMS", blurb: "Gated apps and modules through the AI Connect plugin." },
  { type: "openai", name: "OpenAI", category: "AI", blurb: "Use one of your OpenAI provider keys in projects." },
  { type: "anthropic", name: "Anthropic", category: "AI", blurb: "Use one of your Anthropic provider keys in projects." },
  { type: "openclaw", name: "OpenClaw", category: "Agents", blurb: "Talk to a local OpenClaw agent.", localOnly: true },
];

// Free tier types, mirrored from apps/api/src/lib/tiers.ts FEATURE_LIMITS.
const FREE_TYPES = new Set<IntegrationType>(["sendgrid", "wordpress"]);

interface Row {
  integration_type: IntegrationType;
  status: string;
}

export function IntegrationCatalog({
  getAccessTokenSilently,
  rows,
  onSetUp,
}: {
  getAccessTokenSilently: GetAccessToken;
  // From IntegrationsPanel (onListChanged); null until it has loaded.
  rows: Row[] | null;
  onSetUp: (type: IntegrationType) => void;
}) {
  const [tier, setTier] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSubscription(getAccessTokenSilently)
      .then((s) => !cancelled && setTier(s.tier))
      .catch(() => undefined); // tier only adds a "Pro" tag; Billing shows load errors
    return () => {
      cancelled = true;
    };
  }, [getAccessTokenSilently]);

  return (
    <section className="catalog" aria-label="Integration catalog">
      <div className="catalog__head">
        <h2>Connectors</h2>
        <span className="catalog__count">
          {CATALOG.length} available
          {rows ? ` · ${new Set(rows.map((r) => r.integration_type)).size} connected` : ""}
        </span>
      </div>
      <div className="catalog__grid">
        {CATALOG.map((c) => {
          const mine = rows?.filter((r) => r.integration_type === c.type) ?? [];
          const failed = mine.some((r) => r.status === "failed");
          const proOnly = tier === "free" && !FREE_TYPES.has(c.type);
          return (
            <article key={c.type} className="catalog__card" data-type={c.type}>
              <div className="catalog__row">
                <span className="catalog__cat">{c.category}</span>
                {proOnly ? <span className="catalog__tag">Pro</span> : null}
                {c.localOnly ? <span className="catalog__tag">Local only</span> : null}
              </div>
              <h3>{c.name}</h3>
              <p>{c.blurb}</p>
              <div className="catalog__row catalog__foot">
                <span
                  className={
                    mine.length === 0
                      ? "catalog__state"
                      : failed
                        ? "catalog__state is-failed"
                        : "catalog__state is-on"
                  }
                >
                  {rows === null
                    ? "…"
                    : mine.length === 0
                      ? "Not connected"
                      : failed
                        ? "Needs attention"
                        : mine.length === 1
                          ? "Connected"
                          : `${mine.length} connected`}
                </span>
                {rows !== null && mine.length === 0 ? (
                  <button type="button" onClick={() => onSetUp(c.type)}>
                    Set up
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
