import { useEffect, useState } from "react";
import { Link } from "wouter";

import { SessionExpiredNotice } from "../../components/SessionExpiredNotice";
import { authedFetch, isSessionExpired, type GetAccessToken } from "../../lib/api";

export interface ProjectRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  provisioning_state: "not_started" | "provisioning" | "provisioned" | "failed" | "rolled_back";
  template_choice: string | null;
  subdomain: string | null;
  deployed_url: string | null;
  created_at: string;
  updated_at: string;
}

export const STATE_LABELS: Record<ProjectRow["provisioning_state"], { label: string; cls: string }> = {
  not_started: { label: "Not provisioned", cls: "badge-muted" },
  provisioning: { label: "Provisioning…", cls: "badge-active" },
  provisioned: { label: "Provisioned", cls: "badge-success" },
  failed: { label: "Failed", cls: "badge-error" },
  rolled_back: { label: "Rolled back", cls: "badge-muted" },
};

export const TEMPLATE_LABELS: Record<string, string> = {
  "html-js": "HTML + JavaScript",
  nextjs: "Next.js",
  sveltekit: "SvelteKit",
};

// Deploy: where every project stands, from GET /api/projects. Project
// Genesis provisions GitHub, Render, Vercel, Supabase and Cloudflare DNS; a
// provisioned project links to its live URL. Nothing here deploys by itself.
export function DeployPage({
  getAccessTokenSilently,
}: {
  getAccessTokenSilently: GetAccessToken;
}) {
  const [projects, setProjects] = useState<ProjectRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authedFetch("/api/projects", {}, getAccessTokenSilently);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { projects?: ProjectRow[] };
        if (!cancelled) setProjects(Array.isArray(body.projects) ? body.projects : []);
      } catch (err) {
        if (cancelled) return;
        if (isSessionExpired(err)) setSessionExpired(true);
        else setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getAccessTokenSilently]);

  if (sessionExpired) return <SessionExpiredNotice />;

  const counts = projects
    ? (Object.keys(STATE_LABELS) as ProjectRow["provisioning_state"][]).map((k) => ({
        k,
        n: projects.filter((p) => p.provisioning_state === k).length,
      }))
    : [];

  return (
    <section className="deploy">
      <h2>Deploy</h2>
      <p className="deploy__intro">
        Project Genesis provisions the repo, hosting, database and DNS for each
        project. Start or retry it from <Link href="/projects">Projects</Link>.
      </p>
      {error ? <p className="error">Couldn&apos;t load projects: {error}</p> : null}
      {projects === null && !error ? <p>Loading projects…</p> : null}
      {projects && projects.length === 0 ? (
        <p className="deploy__empty">
          No projects yet. <Link href="/projects">Create one</Link> to provision
          it.
        </p>
      ) : null}
      {projects && projects.length > 0 ? (
        <>
          <div className="deploy__summary">
            {counts
              .filter((c) => c.n > 0)
              .map((c) => (
                <span key={c.k} className={`genesis-badge ${STATE_LABELS[c.k].cls}`}>
                  {c.n} {STATE_LABELS[c.k].label.replace("…", "")}
                </span>
              ))}
          </div>
          <ul className="deploy__list">
            {projects.map((p) => (
              <li key={p.id} className="deploy__item">
                <div className="deploy__main">
                  <Link href={`/projects/${p.id}`} className="deploy__name">
                    {p.name}
                  </Link>
                  <span className={`genesis-badge ${STATE_LABELS[p.provisioning_state]?.cls ?? "badge-muted"}`}>
                    {STATE_LABELS[p.provisioning_state]?.label ?? p.provisioning_state}
                  </span>
                </div>
                <div className="deploy__meta">
                  <span>{p.template_choice ? TEMPLATE_LABELS[p.template_choice] ?? p.template_choice : "No template"}</span>
                  {p.subdomain ? <span>{p.subdomain}</span> : null}
                  <span>Updated {new Date(p.updated_at).toLocaleString()}</span>
                </div>
                {p.deployed_url ? (
                  <a className="deploy__url" href={p.deployed_url} target="_blank" rel="noopener noreferrer">
                    {p.deployed_url} ↗
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
