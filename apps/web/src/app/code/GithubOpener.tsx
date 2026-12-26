import { useEffect, useState } from "react";
import { Link } from "wouter";

import type { GetAccessToken } from "../../lib/api";
import {
  getGithubContents,
  listGithubRepos,
  useGithubIntegration,
  type GithubRepoRow,
} from "../github";

type Entry = { name: string; path: string; type: string; size: number };

// Browse a repo the GitHub integration can reach and open one text file
// (up to 500 KB) into the editor. Read-only: nothing is written back.
export function GithubOpener({
  getAccessTokenSilently,
  onOpen,
  onClose,
}: {
  getAccessTokenSilently: GetAccessToken;
  onOpen: (file: { path: string; content: string; source: string }) => void;
  onClose: () => void;
}) {
  const { integrationId, error: intError } = useGithubIntegration(getAccessTokenSilently);
  const [repos, setRepos] = useState<GithubRepoRow[] | null>(null);
  const [repo, setRepo] = useState<GithubRepoRow | null>(null);
  const [path, setPath] = useState("");
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!integrationId) return;
    let cancelled = false;
    listGithubRepos(integrationId, getAccessTokenSilently)
      .then((r) => !cancelled && setRepos(r))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [integrationId, getAccessTokenSilently]);

  useEffect(() => {
    if (!integrationId || !repo) return;
    let cancelled = false;
    setEntries(null);
    setError(null);
    const [owner, name] = repo.full_name.split("/") as [string, string];
    getGithubContents(integrationId, { owner, repo: name, path, ref: repo.default_branch }, getAccessTokenSilently)
      .then((c) => {
        if (cancelled) return;
        if (c.type === "dir") setEntries(c.entries);
        else setError("That path is a file, not a folder.");
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [integrationId, repo, path, getAccessTokenSilently]);

  async function openFile(e: Entry) {
    if (!integrationId || !repo) return;
    setBusy(true);
    setError(null);
    try {
      const [owner, name] = repo.full_name.split("/") as [string, string];
      const c = await getGithubContents(
        integrationId,
        { owner, repo: name, path: e.path, ref: repo.default_branch },
        getAccessTokenSilently,
      );
      if (c.type !== "file") throw new Error("That path is a folder.");
      onOpen({ path: c.path, content: c.content, source: `${repo.full_name}@${repo.default_branch}` });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gh-open" role="region" aria-label="Open from GitHub">
      <div className="gh-open__head">
        <strong>Open from GitHub</strong>
        <button type="button" onClick={onClose} aria-label="Close Open from GitHub">
          ×
        </button>
      </div>
      {integrationId === undefined ? <p>Checking your GitHub integration…</p> : null}
      {integrationId === null ? (
        <p>
          {intError ? `Couldn't load integrations: ${intError}. ` : "No GitHub integration is connected. "}
          <Link href="/integrations">Connect GitHub</Link>
        </p>
      ) : null}
      {integrationId ? (
        <>
          <select
            aria-label="Repository"
            value={repo?.full_name ?? ""}
            onChange={(e) => {
              setRepo(repos?.find((r) => r.full_name === e.target.value) ?? null);
              setPath("");
            }}
          >
            <option value="" disabled>
              {repos === null ? "Loading repositories…" : `Choose a repository (${repos.length})`}
            </option>
            {repos?.map((r) => (
              <option key={r.id} value={r.full_name}>
                {r.full_name}
              </option>
            ))}
          </select>
          {repo ? (
            <>
              <p className="gh-open__path">
                {repo.full_name}@{repo.default_branch}/{path}
              </p>
              <ul className="gh-open__list">
                {path ? (
                  <li>
                    <button type="button" onClick={() => setPath(path.split("/").slice(0, -1).join("/"))}>
                      ..
                    </button>
                  </li>
                ) : null}
                {entries === null && !error ? <li className="gh-open__muted">Loading…</li> : null}
                {entries?.map((e) => (
                  <li key={e.path}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => (e.type === "dir" ? setPath(e.path) : void openFile(e))}
                    >
                      {e.type === "dir" ? `📁 ${e.name}/` : e.name}
                    </button>
                    {e.type === "file" ? <span className="gh-open__size">{(e.size / 1024).toFixed(1)} KB</span> : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
