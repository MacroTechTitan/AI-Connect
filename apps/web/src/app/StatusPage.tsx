import "./StatusPage.css";

import { useCallback, useEffect, useState } from "react";

import { API_BASE as API_BASE_URL } from "../lib/api";
import { APP_NAME, PLATFORM_NAME } from "../lib/brand";

type Check =
  | { state: "pending" }
  | { state: "up"; latencyMs: number; detail?: string }
  | { state: "down"; reason: string };

interface Version {
  service?: string;
  version?: string;
  commit?: string;
  branch?: string;
}

async function timed(url: string): Promise<{ res: Response; ms: number }> {
  const started = performance.now();
  const controller = new AbortController();
  const t = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    return { res, ms: Math.round(performance.now() - started) };
  } finally {
    window.clearTimeout(t);
  }
}

// Public status page at /status: live checks from your browser against the
// API's /health and /version, plus this web build's identity. Nothing here is
// cached or invented; a failed check says what failed.
export function StatusPage() {
  const [api, setApi] = useState<Check>({ state: "pending" });
  const [version, setVersion] = useState<Version | null>(null);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);

  const run = useCallback(async () => {
    setApi({ state: "pending" });
    try {
      const { res, ms } = await timed(`${API_BASE_URL}/health`);
      const body = (await res.json().catch(() => null)) as { status?: unknown } | null;
      setApi(
        res.ok && body?.status === "ok"
          ? { state: "up", latencyMs: ms }
          : { state: "down", reason: `HTTP ${res.status}` },
      );
    } catch (err) {
      setApi({
        state: "down",
        reason: err instanceof DOMException && err.name === "AbortError" ? "timed out after 10 s" : "no response",
      });
    }
    try {
      const { res } = await timed(`${API_BASE_URL}/version`);
      setVersion(res.ok ? ((await res.json()) as Version) : null);
    } catch {
      setVersion(null);
    }
    setCheckedAt(new Date());
  }, []);

  useEffect(() => {
    void run();
  }, [run]);

  const overall = api.state === "pending" ? "Checking…" : api.state === "up" ? "All systems operational" : "API unreachable";

  return (
    <main className="status">
      <header className="status__head">
        <a href="/" className="status__brand">
          {PLATFORM_NAME} <span>{APP_NAME}</span>
        </a>
        <div role="status" aria-live="polite">
          <h1 className={`status__overall status__overall--${api.state}`}>{overall}</h1>
        </div>
        {checkedAt ? (
          <p className="status__at">
            Checked {checkedAt.toLocaleTimeString()} from your browser ·{" "}
            <button type="button" onClick={() => void run()}>
              Check again
            </button>
          </p>
        ) : null}
      </header>

      <ul className="status__list">
        <li>
          <span className={`status__dot status__dot--${api.state}`} aria-hidden="true" />
          <div>
            <strong>API</strong>
            <span className="status__url">{API_BASE_URL}</span>
          </div>
          <span className="status__val">
            {api.state === "pending" ? "…" : api.state === "up" ? `Up · ${api.latencyMs} ms` : `Down · ${api.reason}`}
          </span>
        </li>
        <li>
          <span className="status__dot status__dot--up" aria-hidden="true" />
          <div>
            <strong>Web app</strong>
            <span className="status__url">{window.location.origin}</span>
          </div>
          <span className="status__val">Up · you are viewing it</span>
        </li>
      </ul>

      <h2>Versions</h2>
      <dl className="status__versions">
        <dt>API</dt>
        <dd>
          {version
            ? `${version.version ?? "?"} · ${version.branch ?? "?"} @ ${(version.commit ?? "?").slice(0, 7)}`
            : api.state === "pending"
              ? "…"
              : "unavailable"}
        </dd>
        <dt>Web</dt>
        <dd>
          {__WEB_BUILD__.branch} @ {__WEB_BUILD__.commit.slice(0, 7)} · built{" "}
          {new Date(__WEB_BUILD__.builtAt).toLocaleString()}
        </dd>
      </dl>
    </main>
  );
}
