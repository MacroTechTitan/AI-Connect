# Meet Matt

Matt is the assistant inside your DevOS workspace. Open it with **Ask Matt** in the top bar on any workspace page, and close it with the × or the Escape key.

## How it works

- **It runs on your own AI key.** Matt sends your message through the same provider key you added under **Settings** (Anthropic, OpenAI or Ollama). Each reply shows the model, tokens, estimated cost and latency.
- **It explains, drafts and reviews. It never acts.** Matt can't change files, run commands or call services. You decide and you act.
- **Nothing you type is stored.** The conversation lives in the page and clears when you reload. AI Connect records cost, tokens and latency for each request, plus a fingerprint and the length of the prompt, never its text.

## Modes

Each mode follows a skill from Maximus, the free open-source engine DevOS is built on:

| Mode | Maximus skill | Use it for |
| --- | --- | --- |
| Ask | none | A plain question |
| Explain | none | A step-by-step walkthrough of code you paste |
| Review code | `maximus-code-review` | Severity-tagged findings with line references and a suggested fix |
| Debug | `maximus-debug-incident` | Reproduce, isolate, rank hypotheses, fix, regression test |
| Write tests | `maximus-eval-and-test` | Unit tests and the edge cases they cover |
| Plan | `maximus-plan-implementation` | A minimum-change plan before any code |

## From the Code page

On **Code**, paste or type into the editor, then use **Review**, **Debug**, **Write tests** or **Explain with Matt**. Matt gets your selection, or the whole file if nothing is selected, and you still press **Send**. Each reply has **Copy**, **Download .md** and **Insert into editor**, which puts the reply's first code block at your cursor. Nothing changes in the editor unless you click it, and the editor clears when you reload.

## If something goes wrong

- **"You haven't added one yet"** — add a provider key under **Settings**, then send again.
- **"Your provider returned an error"** — the message comes from your provider (for example an invalid key or a rate limit).
- **"Your session expired"** — sign in again.
