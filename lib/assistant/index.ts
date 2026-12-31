export const assistantIds = ["claude", "codex", "local", "gemini", "other"] as const;
export type AssistantId = (typeof assistantIds)[number];
export const isAssistant = (v: unknown): v is AssistantId => typeof v === "string" && (assistantIds as readonly string[]).includes(v);

/** `button` ones connect from the page. The others need a key, which only ever goes through a terminal. */
export const assistants: Record<AssistantId, { name: string; how: string; button: boolean; signIn: string; away: boolean; goes: string }> = {
  claude: { name: "Claude", how: "Uses the Claude Code app on this computer, with the sign-in it already has.", button: true, signIn: "claude auth login", away: true, goes: "Anthropic" },
  codex: { name: "Codex", how: "Uses the Codex app on this computer, with the ChatGPT sign-in it already has.", button: true, signIn: "codex login", away: true, goes: "OpenAI" },
  local: { name: "On this computer", how: "Uses Ollama or LM Studio. Free, and nothing leaves this computer.", button: true, signIn: "", away: false, goes: "nobody" },
  gemini: { name: "Gemini", how: "Uses a key from Google AI Studio. With a free key, Google may read and use what you send. Its rules do not allow the Gemini app’s own sign-in here.", button: false, signIn: "", away: true, goes: "Google" },
  other: { name: "Another service", how: "Any service with an OpenAI-style address.", button: false, signIn: "", away: true, goes: "that service" },
};
export const GEMINI_KEY_PAGE = "https://aistudio.google.com/apikey";

export type AssistantConfig = { id: AssistantId; url?: string; model?: string };
