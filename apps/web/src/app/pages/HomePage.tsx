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

async function listFrom(
  path: string,
  key: "projects" | "integrations" | "keys",
  getAccessTokenSilently: GetAccessToken,
): Promise<Record<string, unknown>[]> {
  const res = await authedFetch(path, {}, getAccessTokenSilently);
  if (!res.ok) throw new Error(`${path} responded ${res.status}`);
  const body = (await res.json()) as Record<string, unknown>;
  const list = body[key];
  if (!Array.isArray(list)) throw new Error(`${path} returned no ${key}`);
  return list as Record<string, unknown>[];
}

// Set by the Matt drawer after its first successful reply in this browser.
export const MATT_USED_KEY = "devos.matt.used";

function mattUsed(): boolean {
  try {
    return window.localStorage.getItem(MATT_USED_KEY) === "1";
  } catch {
    return false;
  }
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
  const [keys, setKeys] = useState<Count>(null);
  const [provisioned, setProvisioned] = useState<Count>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const guard = <T,>(set: (v: T | "error") => void) => (err: unknown) => {
      if (cancelled) return;
      if (isSessionExpired(err)) setSessionExpired(true);
      set("error");
    };
    listFrom("/api/projects", "projects", getAccessTokenSilently)
      .then((l) => {
        if (cancelled) return;
        setProjects(l.length);
        setProvisioned(l.filter((p) => p.provisioning_state === "provisioned").length);
      })
      .catch((err) => {
        guard<number>(setProjects)(err);
        guard<number>(setProvisioned)(err);
      });
    listFrom("/api/integrations", "integrations", getAccessTokenSilently)
      .then((l) => !cancelled && setIntegrations(l.length))
      .catch(guard<number>(setIntegrations));
    listFrom("/api/keys", "keys", getAccessTokenSilently)
      .then((l) => !cancelled && setKeys(l.length))
      .catch(guard<number>(setKeys));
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
      <Checklist
        steps={[
          { label: "Add an AI provider key", href: "/settings", done: isPos(keys), loading: keys === null },
          { label: "Connect an integration", href: "/integrations", done: isPos(integrations), loading: integrations === null },
          { label: "Create a project", href: "/projects", done: isPos(projects), loading: projects === null },
          { label: "Provision a project with Project Genesis", href: "/deploy", done: isPos(provisioned), loading: provisioned === null },
          { label: "Ask Matt something", href: "/code", done: mattUsed(), loading: false },
        ]}
      />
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

function isPos(c: Count): boolean {
  return typeof c === "number" && c > 0;
}

// Getting-started checklist from real data; hidden once every step is done.
function Checklist({
  steps,
}: {
  steps: { label: string; href: string; done: boolean; loading: boolean }[];
}) {
  if (steps.some((s) => s.loading)) return null;
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  return (
    <section className="ws-check" aria-label="Getting started">
      <div className="ws-check__head">
        <h2>Getting started</h2>
        <span>
          {done} of {steps.length} done
        </span>
      </div>
      <div className="ws-check__bar" aria-hidden="true">
        <span style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ol>
        {steps.map((s) => (
          <li key={s.label} className={s.done ? "is-done" : undefined}>
            <span className="ws-check__mark" aria-hidden="true">
              {s.done ? "✓" : ""}
            </span>
            {s.done ? (
              <span>{s.label}</span>
            ) : (
              <Link href={s.href}>{s.label}</Link>
            )}
            <span className="visually-hidden">{s.done ? " (done)" : " (to do)"}</span>
          </li>
        ))}
      </ol>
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
