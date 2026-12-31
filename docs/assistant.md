# How the assistant is connected

Written in December 2026. An assistant only ever returns a list of requests. For the box on Today (`lib/assistant/home.ts`) these are things to add, things to move and figures to look up. Dayline looks the figures up itself, so the assistant never sees a reading and cannot make one up. It cannot remove anything. On the Plan screen it returns changes to a draft. Dayline checks each one in `lib/plans/change.ts`: dates stay inside the plan, race day stays, no run or week grows more than a tenth over the biggest in the plan, and no day gets more than two sessions.

## What is sent

Today: what the person wrote, the date, and the names and dates of what is planned in the next 30 days. That includes events, such as a dinner.

Plan: the goal, the equipment, the planned sessions, the date and what the person wrote. The screen shows the text.

Never a name on the account, heart rate, sleep or past workouts.

## The choices

**Claude** runs the installed Claude Code app with `claude -p`. Every tool is off, other settings are ignored, and it starts in an empty temporary folder. Anthropic's terms let a person use their own sign-in with the unmodified app, and forbid other software from taking or passing on that sign-in, so Dayline never reads it.
- Checked live, with real requests.

**Codex** runs the installed Codex app with `codex exec`, in a read-only sandbox with its tools and web search off. The names of those switches change between versions, so Dayline asks the app for its list first and stops when the terminal tool cannot be turned off.
- The command was checked against the real app up to the sign-in. No signed-in account has been used yet.

**Gemini** uses a key from Google AI Studio. Google's terms do not allow other software to use the Gemini app's sign-in. With a free key, Google may use what is sent to improve its products, and people may read it. A lighter model stands in when the first is busy.
- Checked live, with a real request.

**On this computer** looks for Ollama on port 11434, then LM Studio on port 1234.
- Checked with a stand-in server only.

**Another service** needs an address that starts with https, a model name and usually a key. The key is sent only to the address it was given for, and redirects are refused.
- Checked with a stand-in server only.

Sources: [Claude Code headless mode](https://code.claude.com/docs/en/headless), [Claude Code legal page](https://code.claude.com/docs/en/legal-and-compliance), [Codex non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode), [Gemini CLI terms](https://geminicli.com/docs/resources/tos-privacy/), [Gemini API terms](https://ai.google.dev/gemini-api/terms), [Ollama](https://docs.ollama.com/api/openai-compatibility), [LM Studio](https://lmstudio.ai/docs/developer/openai-compat). The Codex, Ollama and Google pages were read as search summaries, and Codex and Gemini also from the help and documents inside the installed apps.
