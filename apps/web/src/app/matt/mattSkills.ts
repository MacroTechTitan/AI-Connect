import { ASSISTANT_NAME, PLATFORM_NAME } from "../../lib/brand";

// Matt is the in-app assistant of the DevOS workspace. It runs on the user's
// own provider key through POST /api/prompt. It explains, drafts and reviews;
// it never takes actions, and it says so. The human decides.

export interface MattSkill {
  id: string;
  label: string;
  // The Maximus skill this mode follows (MacroTechTitan/MaximusAI, skills/).
  // null = plain question, no skill.
  maximusSkill: string | null;
  // Instruction prepended to the user's input. Paraphrases the named skill's
  // own description so the model follows the same procedure.
  instruction: string;
  placeholder: string;
}

export const MATT_SKILLS: MattSkill[] = [
  {
    id: "ask",
    label: "Ask",
    maximusSkill: null,
    instruction: "Answer the question directly and concisely.",
    placeholder: "Ask anything about your project, stack or workflow…",
  },
  {
    id: "explain",
    label: "Explain",
    maximusSkill: null,
    instruction:
      "Explain what the code below does, step by step, for an engineer who has not seen it. Point out anything surprising or risky. Do not rewrite it.",
    placeholder: "Paste code to explain…",
  },
  {
    id: "review",
    label: "Review code",
    maximusSkill: "maximus-code-review",
    instruction:
      "Follow the Maximus skill maximus-code-review. Review the code below for correctness, security, performance and style. Give severity-tagged findings (critical, warning, nit) with line references and a suggested fix for each. Do not rewrite the whole file.",
    placeholder: "Paste a diff, a file or a function to review…",
  },
  {
    id: "debug",
    label: "Debug",
    maximusSkill: "maximus-debug-incident",
    instruction:
      "Follow the Maximus skill maximus-debug-incident. Work systematically: how to reproduce, what to isolate, ranked hypotheses with the evidence that would confirm each, the fix, and a regression test. Do not guess a root cause without saying what evidence it needs.",
    placeholder: "Paste the error, logs and what you expected…",
  },
  {
    id: "tests",
    label: "Write tests",
    maximusSkill: "maximus-eval-and-test",
    instruction:
      "Follow the Maximus skill maximus-eval-and-test. Write tests for the code below: unit tests first, edge cases named, and say which integration or end-to-end checks are still needed.",
    placeholder: "Paste the code to test…",
  },
  {
    id: "plan",
    label: "Plan",
    maximusSkill: "maximus-plan-implementation",
    instruction:
      "Follow the Maximus skill maximus-plan-implementation. Turn the request below into a minimum-change plan before any code: ordered tasks, file-level edits, dependencies, verification steps and rollback.",
    placeholder: "Describe the feature or change…",
  },
];

export function buildMattPrompt(
  skill: MattSkill,
  input: string,
  pageName: string,
  pageContext?: string | null,
): string {
  return [
    `You are ${ASSISTANT_NAME}, the assistant inside the ${PLATFORM_NAME} workspace (hosted app: AI Connect, built on the open-source Maximus engine).`,
    "The user is a technical builder. Be direct and technical. No filler.",
    "You cannot take actions, change files, run commands or call services. You explain, draft and review; the user decides and acts.",
    "If you are not sure of a fact, say so instead of guessing. Never invent names, numbers, URLs or results.",
    `The user is on the ${pageName} page.`,
    ...(pageContext ? [`Page context: ${pageContext}`] : []),
    "",
    skill.instruction,
    "",
    "--- User input ---",
    input,
  ].join("\n");
}

// The first fenced code block in a reply, or null. Used by "Insert into
// editor" so prose around a suggested fix is not pasted into code.
export function firstCodeBlock(text: string): string | null {
  const m = text.match(/```[^\n]*\n([\s\S]*?)```/);
  return m ? m[1]!.replace(/\n$/, "") : null;
}
