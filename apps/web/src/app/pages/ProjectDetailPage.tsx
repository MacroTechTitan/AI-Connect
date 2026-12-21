import { useEffect, useState } from "react";
import { Link } from "wouter";

import { SessionExpiredNotice } from "../../components/SessionExpiredNotice";
import { authedFetch, isSessionExpired, type GetAccessToken } from "../../lib/api";
import { useMatt } from "../matt/MattContext";
import { STATE_LABELS, TEMPLATE_LABELS, type ProjectRow } from "./DeployPage";

interface EventRow {
  id: string;
  step_name: string;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
  created_at: string;
}

interface Health {
  url: string | null;
  state: "up" | "down" | "refused" | "no_url";
  http_status?: number;
  latency_ms?: number;
  reason?: string;
  checked_at: string;
}

// Status values allowed by project_provisioning_events_status_check.
const EVENT_CLS: Record<string, string> = {
  pending: "badge-muted",
  in_progress: "badge-active",
  succeeded: "badge-success",
  failed: "badge-error",
  rolled_back: "badge-muted",
  failed_to_rollback: "badge-error",
};

function duration(a: string | null, b: string | null): string | null {
  if (!a || !b) return null;
  const ms = new Date(b).getTime() - new Date(a).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

// One project: its facts, the provisioning timeline (GET /api/projects/:id/
// events) and an on-demand health check of its deployed URL. Matt gets the
// project's name, state and template as page context while this is open.
export function ProjectDetailPage({
  id,
  getAccessTokenSilently,
}: {
  id: string;
  getAccessTokenSilently: GetAccessToken;
}) {
  const { setPageContext } = useMatt();
  const [project, setProject] = useState<ProjectRow | null>(null);
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [checking, setChecking] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authedFetch(`/api/projects/${id}`, {}, getAccessTokenSilently);
        if (res.status === 404) {
          if (!cancelled) setNotFound(true);
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { project: ProjectRow };
        if (cancelled) return;
        setProject(body.project);
        const ev = await authedFetch(`/api/projects/${id}/events`, {}, getAccessTokenSilently);
        if (!ev.ok) throw new Error(`events: HTTP ${ev.status}`);
        const evBody = (await ev.json()) as { events: EventRow[] };
        if (!cancelled) setEvents(evBody.events ?? []);
      } catch (err) {
        if (cancelled) return;
        if (isSessionExpired(err)) setSessionExpired(true);
        else setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, getAccessTokenSilently]);

  useEffect(() => {
    if (!project) return;
    const state = STATE_LABELS[project.provisioning_state]?.label ?? project.provisioning_state;
    const template = project.template_choice
      ? TEMPLATE_LABELS[project.template_choice] ?? project.template_choice
      : "no template";
    setPageContext(
      `project "${project.name}" — state: ${state}; template: ${template}` +
        (project.deployed_url ? `; deployed at ${project.deployed_url}` : ""),
    );
    return () => setPageContext(null);
  }, [project, setPageContext]);

  async function checkHealth() {
    setChecking(true);
    setHealthError(null);
    try {
      const res = await authedFetch(`/api/projects/${id}/health`, {}, getAccessTokenSilently);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setHealth((await res.json()) as Health);
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : String(err));
    } finally {
      setChecking(false);
    }
  }

  if (sessionExpired) return <SessionExpiredNotice />;
  if (notFound) {
    return (
      <section className="project-detail">
        <h2>Project not found</h2>
        <p>
          It may have been deleted, or it belongs to another organization.{" "}
          <Link href="/deploy">Back to Deploy</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="project-detail">
      <p className="project-detail__back">
        <Link href="/deploy">← Deploy</Link>
      </p>
      {error ? <p className="error">Couldn&apos;t load this project: {error}</p> : null}
      {!project && !error ? <p>Loading project…</p> : null}
      {project ? (
        <>
          <div className="project-detail__head">
            <h2>{project.name}</h2>
            <span className={`genesis-badge ${STATE_LABELS[project.provisioning_state]?.cls ?? "badge-muted"}`}>
              {STATE_LABELS[project.provisioning_state]?.label ?? project.provisioning_state}
            </span>
          </div>
          {project.description ? <p className="project-detail__desc">{project.description}</p> : null}
          <dl className="project-detail__facts">
            <dt>Template</dt>
            <dd>{project.template_choice ? TEMPLATE_LABELS[project.template_choice] ?? project.template_choice : "—"}</dd>
            <dt>Subdomain</dt>
            <dd>{project.subdomain ?? "—"}</dd>
            <dt>Deployed URL</dt>
            <dd>
              {project.deployed_url ? (
                <a href={project.deployed_url} target="_blank" rel="noopener noreferrer">
                  {project.deployed_url} ↗
                </a>
              ) : (
                "—"
              )}
            </dd>
            <dt>Created</dt>
            <dd>{new Date(project.created_at).toLocaleString()}</dd>
            <dt>Updated</dt>
            <dd>{new Date(project.updated_at).toLocaleString()}</dd>
          </dl>

          <div className="project-detail__health">
            <h3>Health</h3>
            {project.deployed_url ? (
              <>
                <button type="button" onClick={() => void checkHealth()} disabled={checking}>
                  {checking ? "Checking…" : health ? "Check again" : "Check now"}
                </button>
                {healthError ? <p className="error">Check failed: {healthError}</p> : null}
                {health ? (
                  <p className={`health health--${health.state}`} role="status">
                    {health.state === "up"
                      ? `Up — HTTP ${health.http_status} in ${health.latency_ms} ms`
                      : health.state === "down"
                        ? `Down — ${health.http_status ? `HTTP ${health.http_status}` : health.reason ?? "no response"}`
                        : health.state === "refused"
                          ? `Not checked — ${health.reason}`
                          : "No deployed URL"}
                    <span className="health__at"> · {new Date(health.checked_at).toLocaleTimeString()}</span>
                  </p>
                ) : null}
              </>
            ) : (
              <p className="project-detail__muted">No deployed URL yet. Provision the project from Projects first.</p>
            )}
          </div>

          <div className="project-detail__timeline">
            <h3>Provisioning timeline</h3>
            {events === null ? <p>Loading timeline…</p> : null}
            {events && events.length === 0 ? (
              <p className="project-detail__muted">No provisioning runs yet.</p>
            ) : null}
            {events && events.length > 0 ? (
              <ol className="timeline">
                {events.map((e) => (
                  <li key={e.id} className="timeline__item">
                    <div className="timeline__row">
                      <span className="timeline__step">{e.step_name}</span>
                      <span className={`genesis-badge ${EVENT_CLS[e.status] ?? "badge-muted"}`}>{e.status}</span>
                      {duration(e.started_at, e.completed_at) ? (
                        <span className="timeline__dur">{duration(e.started_at, e.completed_at)}</span>
                      ) : null}
                    </div>
                    <span className="timeline__at">{new Date(e.created_at).toLocaleString()}</span>
                    {e.error_message ? <p className="timeline__err">{e.error_message}</p> : null}
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
