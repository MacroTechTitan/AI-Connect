import "./CodePage.css";

import { lazy, Suspense, useEffect, useRef } from "react";

import type { CodeEditorHandle } from "../code/CodeEditor";
import { useMatt } from "../matt/MattContext";

const CodeEditor = lazy(() => import("../code/CodeEditor"));

export const CODE_LANGUAGES: { id: string; label: string }[] = [
  { id: "typescript", label: "TypeScript" },
  { id: "javascript", label: "JavaScript" },
  { id: "python", label: "Python" },
  { id: "go", label: "Go" },
  { id: "rust", label: "Rust" },
  { id: "java", label: "Java" },
  { id: "csharp", label: "C#" },
  { id: "cpp", label: "C / C++" },
  { id: "php", label: "PHP" },
  { id: "ruby", label: "Ruby" },
  { id: "sql", label: "SQL" },
  { id: "shell", label: "Shell" },
  { id: "html", label: "HTML" },
  { id: "css", label: "CSS" },
  { id: "yaml", label: "YAML" },
  { id: "markdown", label: "Markdown" },
];

export interface CodeState {
  fileName: string;
  language: string;
  content: string;
}

export const EMPTY_CODE: CodeState = {
  fileName: "",
  language: "typescript",
  content: "",
};

const ACTIONS: { skillId: string; label: string }[] = [
  { skillId: "review", label: "Review with Matt" },
  { skillId: "debug", label: "Debug with Matt" },
  { skillId: "tests", label: "Write tests with Matt" },
  { skillId: "explain", label: "Explain with Matt" },
];

// Code view: an editor for code you paste or type. Matt's actions take the
// selection (or the whole file) into the Matt panel; you still press Send,
// and Matt's drafts only land in the editor when you click "Insert into
// editor". Content lives in memory only and clears on reload.
export function CodePage({
  code,
  onCodeChange,
}: {
  code: CodeState;
  onCodeChange: (next: CodeState) => void;
}) {
  const { ask, setInsertTarget } = useMatt();
  const handle = useRef<CodeEditorHandle | null>(null);

  useEffect(() => {
    return () => setInsertTarget(null);
  }, [setInsertTarget]);

  function onReady(h: CodeEditorHandle) {
    handle.current = h;
    setInsertTarget((text: string) => h.insertAtCursor(text));
  }

  function run(skillId: string) {
    const text = handle.current?.getSelectionOrAll() ?? code.content;
    const header = code.fileName ? `File: ${code.fileName} (${code.language})\n\n` : `Language: ${code.language}\n\n`;
    ask(skillId, header + text);
  }

  const empty = code.content.trim() === "";

  return (
    <section className="code-view">
      <div className="code-view__bar">
        <input
          className="code-view__name"
          value={code.fileName}
          onChange={(e) => onCodeChange({ ...code, fileName: e.target.value })}
          placeholder="File name (optional)"
          aria-label="File name"
        />
        <select
          value={code.language}
          onChange={(e) => onCodeChange({ ...code, language: e.target.value })}
          aria-label="Language"
        >
          {CODE_LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
        <div className="code-view__actions">
          {ACTIONS.map((a) => (
            <button
              key={a.skillId}
              type="button"
              disabled={empty}
              title={empty ? "Paste or type some code first" : "Uses the selection, or the whole file"}
              onClick={() => run(a.skillId)}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
      <div className="code-view__editor" data-testid="code-editor">
        <Suspense fallback={<p className="code-view__loading">Loading editor…</p>}>
          <CodeEditor
            value={code.content}
            language={code.language}
            onChange={(content) => onCodeChange({ ...code, content })}
            onReady={onReady}
          />
        </Suspense>
      </div>
      <p className="code-view__note">
        Paste or type code. Matt&apos;s actions use your selection, or the whole
        file if nothing is selected. The editor clears when you reload.
      </p>
    </section>
  );
}
