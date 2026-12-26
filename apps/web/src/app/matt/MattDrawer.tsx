import "./MattDrawer.css";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";

import {
  authedFetch,
  isSessionExpired,
  type GetAccessToken,
} from "../../lib/api";
import { ASSISTANT_NAME } from "../../lib/brand";
import { createGithubIssue, listGithubRepos, useGithubIntegration, type GithubRepoRow } from "../github";
import { MATT_USED_KEY } from "../pages/HomePage";
import { formatCost } from "../panels";
import { useMatt, type MattSeed } from "./MattContext";
import {
  MATT_SKILLS,
  buildMattPrompt,
  firstCodeBlock,
  type MattSkill,
} from "./mattSkills";

interface MattReply {
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: number | null;
  latencyMs: number;
}

interface Turn {
  id: number;
  role: "user" | "matt" | "error";
  skillLabel?: string;
  text: string;
  meta?: MattReply;
  needsKey?: boolean;
}

// Matt's conversation lives in component state only: it is gone on reload,
// and nothing here persists prompt text (the API logs cost/tokens/latency,
// never the prompt). Every reply runs on the user's own provider key.
export function MattDrawer({
  open,
  onClose,
  pageName,
  getAccessTokenSilently,
  seed,
  pageContext,
}: {
  open: boolean;
  onClose: () => void;
  pageName: string;
  getAccessTokenSilently: GetAccessToken;
  seed?: MattSeed | null;
  pageContext?: string | null;
}) {
  const { insertTarget } = useMatt();
  const { integrationId: githubId } = useGithubIntegration(getAccessTokenSilently, open);
  const [issueFor, setIssueFor] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [skill, setSkill] = useState<MattSkill>(MATT_SKILLS[0]!);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [sending, setSending] = useState(false);
  const nextId = useRef(1);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // A page handed Matt a mode and input: prefill, don't send.
  useEffect(() => {
    if (!seed) return;
    const s = MATT_SKILLS.find((k) => k.id === seed.skillId);
    if (s) setSkill(s);
    setInput(seed.input);
    inputRef.current?.focus();
  }, [seed]);

  async function copy(t: Turn) {
    try {
      await navigator.clipboard.writeText(t.text);
      setCopiedId(t.id);
      window.setTimeout(() => setCopiedId((c) => (c === t.id ? null : c)), 1500);
    } catch {
      push({ role: "error", text: "Couldn't copy: the browser blocked clipboard access." });
    }
  }

  function download(t: Turn) {
    const blob = new Blob([t.text], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `matt-reply-${t.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [turns, sending]);

  function push(turn: Omit<Turn, "id">) {
    const id = nextId.current++;
    setTurns((t) => [...t, { ...turn, id }]);
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    push({ role: "user", text, skillLabel: skill.label });
    setInput("");
    setSending(true);
    try {
      const res = await authedFetch(
        "/api/prompt",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: buildMattPrompt(skill, text, pageName, pageContext),
          }),
        },
        getAccessTokenSilently,
      );
      const body = (await res.json().catch(() => null)) as
        | (Partial<MattReply> & {
            response?: string;
            error?: string;
            reason?: string;
            providerErrorCode?: string;
            providerErrorMessage?: string;
          })
        | null;

      if (res.ok && body && typeof body.response === "string") {
        try {
          window.localStorage.setItem(MATT_USED_KEY, "1");
        } catch {
          // storage unavailable: the Home checklist just won't tick this step
        }
        push({
          role: "matt",
          text: body.response,
          meta: {
            model: body.model ?? "",
            inputTokens: body.inputTokens ?? null,
            outputTokens: body.outputTokens ?? null,
            estimatedCostUsd: body.estimatedCostUsd ?? null,
            latencyMs: body.latencyMs ?? 0,
          },
        });
      } else if (res.status === 400 && body?.error === "no_provider_key") {
        push({
          role: "error",
          text: `${ASSISTANT_NAME} runs on your own AI provider key, and you haven't added one yet.`,
          needsKey: true,
        });
      } else if (res.status === 502 && body?.error === "provider_error") {
        push({
          role: "error",
          text: `Your provider returned an error: ${
            body.providerErrorMessage ?? body.providerErrorCode ?? "unknown"
          }`,
        });
      } else {
        push({
          role: "error",
          text: `Request failed (HTTP ${res.status}${
            body?.reason || body?.error ? `: ${body.reason ?? body.error}` : ""
          }).`,
        });
      }
    } catch (err) {
      push({
        role: "error",
        text: isSessionExpired(err)
          ? "Your session expired. Sign in again to keep using Matt."
          : "Couldn't reach the server. Check your connection and try again.",
      });
    } finally {
      setSending(false);
    }
  }

  if (!open) return null;

  return (
    <aside className="matt" aria-label={ASSISTANT_NAME}>
      <header className="matt__head">
        <div>
          <strong>{ASSISTANT_NAME}</strong>
          <span className="matt__sub">
            Runs on your AI key · explains and drafts, never acts
          </span>
        </div>
        <button
          type="button"
          className="matt__close"
          onClick={onClose}
          aria-label={`Close ${ASSISTANT_NAME}`}
        >
          ×
        </button>
      </header>

      <div className="matt__skills" role="radiogroup" aria-label="Mode">
        {MATT_SKILLS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={s.id === skill.id}
            className={s.id === skill.id ? "matt__chip is-on" : "matt__chip"}
            onClick={() => setSkill(s)}
            title={s.maximusSkill ? `Maximus skill: ${s.maximusSkill}` : undefined}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="matt__list" ref={listRef}>
        {turns.length === 0 ? (
          <p className="matt__empty">
            Pick a mode, paste your code or question, and send. Each mode
            follows a skill from the open-source Maximus engine. The
            conversation clears when you reload.
          </p>
        ) : null}
        {turns.map((t) => (
          <div key={t.id} className={`matt__turn matt__turn--${t.role}`}>
            {t.role === "user" && t.skillLabel ? (
              <span className="matt__tag">{t.skillLabel}</span>
            ) : null}
            <div className="matt__text">{t.text}</div>
            {t.needsKey ? (
              <Link href="/settings" className="matt__keylink">
                Add an AI key in Settings →
              </Link>
            ) : null}
            {t.role === "matt" ? (
              <div className="matt__replyactions">
                <button type="button" onClick={() => void copy(t)}>
                  {copiedId === t.id ? "Copied" : "Copy"}
                </button>
                <button type="button" onClick={() => download(t)}>
                  Download .md
                </button>
                {githubId ? (
                  <button
                    type="button"
                    aria-expanded={issueFor === t.id}
                    onClick={() => setIssueFor(issueFor === t.id ? null : t.id)}
                  >
                    Create GitHub issue
                  </button>
                ) : null}
                {insertTarget ? (
                  <button
                    type="button"
                    onClick={() => {
                      insertTarget(firstCodeBlock(t.text) ?? t.text);
                      // On narrow screens the drawer covers the editor; close
                      // it so the user sees what was inserted.
                      if (window.innerWidth < 1100) onClose();
                    }}
                    title={
                      firstCodeBlock(t.text)
                        ? "Inserts the first code block at the cursor"
                        : "Inserts the reply at the cursor"
                    }
                  >
                    Insert into editor
                  </button>
                ) : null}
              </div>
            ) : null}
            {githubId && issueFor === t.id ? (
              <IssueForm
                integrationId={githubId}
                reply={t.text}
                getAccessTokenSilently={getAccessTokenSilently}
              />
            ) : null}
            {t.meta ? (
              <div className="matt__meta">
                <span>{t.meta.model || "—"}</span>
                <span>
                  {t.meta.inputTokens ?? "—"} in / {t.meta.outputTokens ?? "—"}{" "}
                  out
                </span>
                <span>{formatCost(t.meta.estimatedCostUsd)}</span>
                <span>{t.meta.latencyMs} ms</span>
              </div>
            ) : null}
          </div>
        ))}
        {sending ? <p className="matt__pending">{ASSISTANT_NAME} is working…</p> : null}
      </div>

      <form className="matt__form" onSubmit={(e) => void send(e)}>
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              void send(e);
            }
          }}
          placeholder={skill.placeholder}
          maxLength={90_000}
          rows={4}
          aria-label={`Message ${ASSISTANT_NAME}`}
        />
        <div className="matt__actions">
          <span className="matt__hint">Ctrl/⌘ + Enter to send</span>
          <button
            type="submit"
            className="btn-primary"
            disabled={sending || input.trim() === ""}
          >
            {sending ? "Sending…" : "Send"}
          </button>
        </div>
      </form>
    </aside>
  );
}

// Turns a Matt reply into a GitHub issue in a repo the integration can
// reach. Prefilled, editable, and only created when the user clicks Create.
function IssueForm({
  integrationId,
  reply,
  getAccessTokenSilently,
}: {
  integrationId: string;
  reply: string;
  getAccessTokenSilently: GetAccessToken;
}) {
  const firstLine =
    reply
      .split("\n")
      .map((l) => l.replace(/^#+\s*/, "").trim())
      .find((l) => l.length > 0) ?? "Matt finding";
  const [repos, setRepos] = useState<GithubRepoRow[] | null>(null);
  const [repo, setRepo] = useState("");
  const [title, setTitle] = useState(firstLine.slice(0, 120));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ number: number; html_url: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    listGithubRepos(integrationId, getAccessTokenSilently)
      .then((r) => {
        if (cancelled) return;
        setRepos(r);
        if (r.length === 1) setRepo(r[0]!.full_name);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [integrationId, getAccessTokenSilently]);

  async function create() {
    const [owner, name] = repo.split("/");
    if (!owner || !name || !title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setCreated(
        await createGithubIssue(
          integrationId,
          {
            owner,
            repo: name,
            title: title.trim(),
            body: `${reply}\n\n---\n_Drafted with ${ASSISTANT_NAME} in DevOS._`,
          },
          getAccessTokenSilently,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <p className="matt__issue-done" role="status">
        Created{" "}
        <a href={created.html_url} target="_blank" rel="noopener noreferrer">
          issue #{created.number} ↗
        </a>
      </p>
    );
  }

  return (
    <div className="matt__issue">
      <select aria-label="Repository for the issue" value={repo} onChange={(e) => setRepo(e.target.value)}>
        <option value="" disabled>
          {repos === null ? "Loading repositories…" : "Choose a repository"}
        </option>
        {repos?.map((r) => (
          <option key={r.id} value={r.full_name}>
            {r.full_name}
          </option>
        ))}
      </select>
      <input aria-label="Issue title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={256} />
      <button type="button" disabled={busy || !repo || !title.trim()} onClick={() => void create()}>
        {busy ? "Creating…" : "Create issue"}
      </button>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
