import "./CommandPalette.css";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";

import { ASSISTANT_NAME } from "../lib/brand";
import { useMatt } from "./matt/MattContext";
import { MATT_SKILLS } from "./matt/mattSkills";

interface Command {
  id: string;
  label: string;
  hint: string;
  run: () => void;
}

// Dispatch this on window to open the palette (the top-bar button does).
export const OPEN_PALETTE_EVENT = "devos:open-palette";

// Ctrl/⌘+K anywhere in the workspace. Every command maps to something that
// already exists: a page, a Matt mode, Help or the public status page.
export function CommandPalette({ pages }: { pages: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [, navigate] = useLocation();
  const { ask } = useMatt();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const commands = useMemo<Command[]>(
    () => [
      ...pages.map((p) => ({
        id: `go:${p.href}`,
        label: `Go to ${p.label}`,
        hint: "Page",
        run: () => navigate(p.href),
      })),
      ...MATT_SKILLS.map((s) => ({
        id: `matt:${s.id}`,
        label: `${ASSISTANT_NAME}: ${s.label}`,
        hint: s.maximusSkill ?? "Matt",
        run: () => ask(s.id, ""),
      })),
      { id: "help", label: "Open Help Center", hint: "Help", run: () => window.location.assign("/help") },
      { id: "status", label: "Open system status", hint: "Status", run: () => window.location.assign("/status") },
    ],
    [pages, navigate, ask],
  );

  const q = query.trim().toLowerCase();
  const shown = q
    ? commands.filter((c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q))
    : commands;

  function runAt(i: number) {
    const c = shown[i];
    if (!c) return;
    setOpen(false);
    c.run();
  }

  if (!open) return null;

  return (
    <div className="palette__backdrop" onClick={() => setOpen(false)}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, shown.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              runAt(active);
            }
          }}
          placeholder="Type a command or page…"
          aria-label="Command"
          aria-controls="palette-list"
          aria-activedescendant={shown[active] ? `palette-${shown[active]!.id}` : undefined}
        />
        <ul id="palette-list" role="listbox" className="palette__list">
          {shown.length === 0 ? <li className="palette__empty">No matching command</li> : null}
          {shown.map((c, i) => (
            <li
              key={c.id}
              id={`palette-${c.id}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "palette__item is-active" : "palette__item"}
              onMouseEnter={() => setActive(i)}
              onClick={() => runAt(i)}
            >
              <span>{c.label}</span>
              <span className="palette__hint">{c.hint}</span>
            </li>
          ))}
        </ul>
        <p className="palette__foot">↑ ↓ to move · Enter to run · Esc to close</p>
      </div>
    </div>
  );
}
