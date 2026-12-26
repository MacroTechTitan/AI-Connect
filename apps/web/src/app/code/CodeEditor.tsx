// Monaco editor, loaded lazily (React.lazy in CodePage) so the editor and its
// worker stay out of the main bundle. Only syntax highlighting is bundled
// (basic-languages); no language services, so no per-language workers.
import Editor, { loader, type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import "monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution";
import "monaco-editor/esm/vs/basic-languages/csharp/csharp.contribution";
import "monaco-editor/esm/vs/basic-languages/css/css.contribution";
import "monaco-editor/esm/vs/basic-languages/go/go.contribution";
import "monaco-editor/esm/vs/basic-languages/html/html.contribution";
import "monaco-editor/esm/vs/basic-languages/java/java.contribution";
import "monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution";
import "monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution";
import "monaco-editor/esm/vs/basic-languages/php/php.contribution";
import "monaco-editor/esm/vs/basic-languages/python/python.contribution";
import "monaco-editor/esm/vs/basic-languages/ruby/ruby.contribution";
import "monaco-editor/esm/vs/basic-languages/rust/rust.contribution";
import "monaco-editor/esm/vs/basic-languages/shell/shell.contribution";
import "monaco-editor/esm/vs/basic-languages/sql/sql.contribution";
import "monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution";
import "monaco-editor/esm/vs/basic-languages/yaml/yaml.contribution";
import { useEffect, useRef } from "react";

window.MonacoEnvironment = { getWorker: () => new EditorWorker() };
// Use the bundled monaco instead of @monaco-editor/react's default CDN load.
loader.config({ monaco });

export interface CodeEditorHandle {
  getSelectionOrAll: () => string;
  insertAtCursor: (text: string) => void;
}

export default function CodeEditor({
  value,
  language,
  onChange,
  onReady,
}: {
  value: string;
  language: string;
  onChange: (v: string) => void;
  onReady: (h: CodeEditorHandle) => void;
}) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  const handleMount: OnMount = (editor) => {
    editorRef.current = editor as unknown as monaco.editor.IStandaloneCodeEditor;
    onReady({
      getSelectionOrAll: () => {
        const ed = editorRef.current;
        if (!ed) return "";
        const sel = ed.getSelection();
        const model = ed.getModel();
        if (!model) return "";
        if (sel && !sel.isEmpty()) return model.getValueInRange(sel);
        return model.getValue();
      },
      insertAtCursor: (text: string) => {
        const ed = editorRef.current;
        if (!ed) return;
        const sel = ed.getSelection();
        if (!sel) return;
        ed.executeEdits("matt", [{ range: sel, text, forceMoveMarkers: true }]);
        ed.focus();
      },
    });
  };

  useEffect(() => () => {
    editorRef.current = null;
  }, []);

  return (
    <Editor
      height="100%"
      theme="vs-dark"
      language={language}
      value={value}
      onChange={(v) => onChange(v ?? "")}
      onMount={handleMount}
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        tabSize: 2,
        wordWrap: "on",
      }}
    />
  );
}
