import { useEffect, useState } from "react";
import { Link } from "wouter";

import { SessionExpiredNotice } from "../../components/SessionExpiredNotice";
import {
  authedFetch,
  isSessionExpired,
  type GetAccessToken,
} from "../../lib/api";
import { PLATFORM_NAME } from "../../lib/brand";
import { fetchSubscription } from "../../lib/subscription";

type Count = number | "error" | null; // null = loading

async function countFrom(
  path: string,
  key: "projects" | "integrations",
  getAccessTokenSilently: GetAccessToken,
): Promise<number> {
  const res = await authedFetch(path, {}, getAccessTokenSilently);
  if (!res.ok) throw new Error(`${path} responded ${res.status}`);
  const body = (await res.json()) as Record<string, unknown>;
  const list = body[key];
  if (!Array.isArray(list)) throw new Error(`${path} returned no ${key}`);
  return list.length;
}

// Workspace home: real counts from the API, and the next step for each area.
export function HomePage({
  getAccessTokenSilently,
}: {
  getAccessTokenSilently: GetAccessToken;
}) {
  const [projects, setProjects] = useState<Count>(null);
  const [integrations, setIntegrations] = useState<Count>(null);
  const [tier, setTier] = useState<string | "error" | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const guard = <T,>(set: (v: T | "error") => void) => (err: unknown) => {
      if (cancelled) return;
      if (isSessionExpired(err)) setSessionExpired(true);
      set("error");
    };
    countFrom("/api/projects", "projects", getAccessTokenSilently)
      .then((n) => !cancelled && setProjects(n))
      .catch(guard<number>(setProjects));
    countFrom("/api/integrations", "integrations", getAccessTokenSilently)
      .then((n) => !cancelled && setIntegrations(n))
      .catch(guard<number>(setIntegrations));
    fetchSubscription(getAccessTokenSilently)
      .then((s) => !cancelled && setTier(s.tier))
      .catch(guard<string>(setTier));
    return () => {
      cancelled = true;
    };
  }, [getAccessTokenSilently]);

  if (sessionExpired) return <SessionExpiredNotice />;

  return (
    <section className="ws-home">
      <h1 className="ws-home__title">{PLATFORM_NAME} workspace</h1>
      <div className="ws-home__grid">
        <Tile
          label="Projects"
          value={projects}
          href="/projects"
          action="Open projects"
        />
        <Tile
          label="Integrations"
          value={integrations}
          href="/integrations"
          action="Manage integrations"
        />
        <Tile
          label="Plan"
          value={tier === null || tier === "error" ? tier : capitalize(tier)}
          href="/billing"
          action="View billing"
        />
      </div>
      <div className="ws-home__next">
        <h2>Next steps</h2>
        <ul>
          <li>
            <Link href="/projects">Create a project</Link> — Project Genesis
            sets up the repo, hosting and database.
          </li>
          <li>
            <Link href="/integrations">Add an integration</Link> — GitHub,
            Stripe, Auth0, WordPress, OpenClaw.
          </li>
          <li>
            <Link href="/settings">Add an AI provider key</Link> — your own
            Anthropic, OpenAI or Ollama key.
          </li>
        </ul>
      </div>
    </section>
  );
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Tile({
  label,
  value,
  href,
  action,
}: {
  label: string;
  value: number | string | "error" | null;
  href: string;
  action: string;
}) {
  return (
    <div className="ws-tile">
      <span className="ws-tile__label">{label}</span>
      <span className="ws-tile__value">
        {value === null ? "…" : value === "error" ? "Couldn't load" : value}
      </span>
      <Link href={href} className="ws-tile__action">
        {action} →
      </Link>
    </div>
  );
}
