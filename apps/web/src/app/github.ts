import { useEffect, useState } from "react";

import { authedFetch, type GetAccessToken } from "../lib/api";

export interface GithubRepoRow {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  html_url: string;
  default_branch: string;
  description: string | null;
}

export type GithubContents =
  | { type: "dir"; entries: { name: string; path: string; type: string; size: number }[] }
  | { type: "file"; path: string; size: number; sha: string; content: string };

async function jsonOrThrow<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as (T & { message?: string; error?: string }) | null;
  if (!res.ok) {
    throw new Error(body?.message ?? body?.error ?? `HTTP ${res.status}`);
  }
  return body as T;
}

// The org's validated GitHub integration, if any (the first one).
// undefined = still loading; null = none connected.
export function useGithubIntegration(getAccessTokenSilently: GetAccessToken, enabled = true) {
  const [id, setId] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        const body = await jsonOrThrow<{
          integrations: { id: string; integration_type: string; status: string }[];
        }>(await authedFetch("/api/integrations", {}, getAccessTokenSilently));
        const gh = body.integrations.find(
          (i) => i.integration_type === "github" && i.status === "validated",
        );
        if (!cancelled) setId(gh ? gh.id : null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setId(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getAccessTokenSilently, enabled]);
  return { integrationId: id, error };
}

export async function listGithubRepos(
  integrationId: string,
  getAccessTokenSilently: GetAccessToken,
): Promise<GithubRepoRow[]> {
  const body = await jsonOrThrow<{ repositories: GithubRepoRow[] }>(
    await authedFetch(`/api/integrations/${integrationId}/github/repositories`, {}, getAccessTokenSilently),
  );
  return body.repositories;
}

export async function getGithubContents(
  integrationId: string,
  params: { owner: string; repo: string; path: string; ref?: string },
  getAccessTokenSilently: GetAccessToken,
): Promise<GithubContents> {
  const q = new URLSearchParams({ owner: params.owner, repo: params.repo, path: params.path });
  if (params.ref) q.set("ref", params.ref);
  return jsonOrThrow<GithubContents>(
    await authedFetch(
      `/api/integrations/${integrationId}/github/contents?${q.toString()}`,
      {},
      getAccessTokenSilently,
    ),
  );
}

export async function createGithubIssue(
  integrationId: string,
  params: { owner: string; repo: string; title: string; body: string },
  getAccessTokenSilently: GetAccessToken,
): Promise<{ number: number; html_url: string }> {
  return jsonOrThrow<{ number: number; html_url: string }>(
    await authedFetch(
      `/api/integrations/${integrationId}/github/issues`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      },
      getAccessTokenSilently,
    ),
  );
}

const EXT_LANG: Record<string, string> = {
  ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript",
  py: "python", go: "go", rs: "rust", java: "java", cs: "csharp", c: "cpp", h: "cpp", cpp: "cpp", hpp: "cpp", cc: "cpp",
  php: "php", rb: "ruby", sql: "sql", sh: "shell", bash: "shell", html: "html", htm: "html", css: "css",
  yml: "yaml", yaml: "yaml", md: "markdown", mdx: "markdown",
};

export function languageForPath(path: string, fallback: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return EXT_LANG[ext] ?? fallback;
}
