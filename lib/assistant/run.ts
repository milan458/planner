// Asks the person's own assistant one question and gets JSON back. The command-line
// apps run with every tool off, in an empty folder, and see only the text sent here.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { realDb } from "@/lib/db";
import { readSecret } from "@/sync/secrets";
import { assistants, type AssistantConfig, type AssistantId } from "./index";

export type Answer = { ok: true; value: unknown } | { ok: false; text: string };
type Question = { system: string; text: string; schema: object };

export function readAssistant(): AssistantConfig | null {
  const row = realDb().get<{ value: string }>("SELECT value FROM setting WHERE key = 'assistant'");
  return row ? (JSON.parse(row.value) as AssistantConfig) : null;
}
export const saveAssistant = (config: AssistantConfig | null) =>
  void (config ? realDb().upsert("setting", ["key"], { key: "assistant", value: JSON.stringify(config) }) : realDb().run("DELETE FROM setting WHERE key = 'assistant'"));

const windows = process.platform === "win32";
/** A dashboard started by the computer itself has a short PATH, so the usual places are looked in too. */
function folders() {
  const home = homedir();
  const nvm = join(home, ".nvm", "versions", "node");
  return [
    ...(process.env.PATH ?? "").split(delimiter), dirname(process.execPath), join(home, ".local", "bin"), join(home, ".claude", "local"), join(home, ".npm-global", "bin"), join(home, ".bun", "bin"), join(home, ".volta", "bin"),
    "/opt/homebrew/bin", "/usr/local/bin", ...(process.env.APPDATA ? [join(process.env.APPDATA, "npm")] : []), ...(existsSync(nvm) ? readdirSync(nvm).reverse().map((v) => join(nvm, v, "bin")) : []),
  ].filter(Boolean);
}
export function findApp(name: "claude" | "codex") {
  for (const dir of folders()) for (const end of windows ? [".exe", ".cmd"] : [""]) if (existsSync(join(dir, name + end))) return join(dir, name + end);
  return null;
}

function run(app: string, args: string[], input: string, cwd: string, ms: number): Promise<{ code: number | null; out: string; late: boolean }> {
  return new Promise((done) => {
    // npm's shortcuts on Windows only start through its shell. Every argument is fixed text; what the person typed goes in as input.
    const shell = app.endsWith(".cmd");
    const child = spawn(shell ? `"${app}"` : app, shell ? args.map((a) => `"${a}"`) : args, {
      cwd, shell, windowsHide: true, stdio: ["pipe", "pipe", "ignore"], env: { ...process.env, NODE_OPTIONS: "", PATH: [...new Set(folders())].join(delimiter) },
    });
    let out = "";
    let late = false;
    const timer = setTimeout(() => ((late = true), child.kill()), ms);
    child.stdout.on("data", (d) => out.length < 2_000_000 && (out += String(d)));
    child.stdin.on("error", () => {});
    child.on("error", () => (clearTimeout(timer), done({ code: -1, out, late })));
    child.on("close", (code) => (clearTimeout(timer), done({ code, out, late })));
    child.stdin.end(input);
  });
}

/** The JSON object in an answer, even inside a code block or a list. */
export function findJson(text: string): unknown {
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from < 0 || to < from) return undefined;
  try {
    return JSON.parse(text.slice(from, to + 1)) as unknown;
  } catch {
    return undefined;
  }
}
const read = (name: string, text: string): Answer => {
  const value = findJson(text);
  return value === undefined ? { ok: false, text: `${name} answered in a way Dayline could not read. Try again, or word it differently.` } : { ok: true, value };
};

const WAIT = 180_000;
const withSchema = (q: Question) => `${q.text}\n\nAnswer with one JSON object and nothing else. It must match this JSON Schema:\n${JSON.stringify(q.schema)}`;

async function askApp(id: "claude" | "codex", q: Question, ms: number): Promise<Answer> {
  const { name, signIn } = assistants[id];
  const app = findApp(id);
  if (!app) return { ok: false, text: `The ${id === "claude" ? "Claude Code" : "Codex"} app is not on this computer. Install it, sign in, then connect again.` };
  const dir = mkdtempSync(join(tmpdir(), "dayline-ask-"));
  const signedOut: Answer = { ok: false, text: `${name} is not signed in. In a terminal, run: ${signIn}` };
  const late: Answer = { ok: false, text: `${name} took too long to answer. Try again.` };
  try {
    if (id === "claude") {
      const status = await run(app, ["auth", "status"], "", dir, 20_000);
      if (status.code === 1) return signedOut;
      const r = await run(app, ["-p", "--output-format", "json", "--tools", "", "--disallowedTools", "*", "--strict-mcp-config", "--safe-mode", "--no-session-persistence", "--system-prompt", q.system], withSchema(q), dir, ms);
      if (r.late) return late;
      const result = findJson(r.out) as { is_error?: boolean; result?: string } | undefined;
      if (!result || result.is_error || typeof result.result !== "string") return { ok: false, text: /limit/i.test(result?.result ?? "") ? "Claude has reached its usage limit for now. Try again later." : `Claude could not answer. To see why, open a terminal and run: claude` };
      return read(name, result.result);
    }
    const status = await run(app, ["login", "status"], "", dir, 20_000);
    if (status.code === 1) return signedOut;
    // Newer and older versions name their tools differently, and refuse a name they do not know.
    const known = (await run(app, ["features", "list"], "", dir, 20_000)).out.split("\n").map((l) => l.trim().split(/\s+/)[0]!);
    if (!known.includes("shell_tool")) return { ok: false, text: "This version of Codex cannot have its tools switched off. Update it, then connect again." };
    const off = ["shell_tool", "unified_exec", "apps", "plugins", "hooks", "browser_use", "computer_use", "view_image"].filter((f) => known.includes(f)).flatMap((f) => ["--disable", f]);
    writeFileSync(join(dir, "schema.json"), JSON.stringify(q.schema));
    const r = await run(
      app,
      ["exec", "--sandbox", "read-only", "--skip-git-repo-check", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--web-search", "disabled", ...off, "--output-schema", "schema.json", "--output-last-message", "answer.txt", "--color", "never", "-"],
      `${q.system}\nDo not use any tools or read any files.\n\n${withSchema(q)}`, dir, ms,
    );
    if (r.late) return late;
    if (r.code !== 0 || !existsSync(join(dir, "answer.txt"))) return { ok: false, text: "Codex could not answer. To see why, open a terminal and run: codex" };
    return read(name, readFileSync(join(dir, "answer.txt"), "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const isHere = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
async function http(url: string, init: RequestInit, ms: number) {
  // A redirect could carry the key and the plan somewhere else.
  return fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(ms) });
}
const trouble = (name: string, status: number): Answer => ({
  ok: false,
  text: status === 401 || status === 403 ? `${name} did not accept the key. Make a new one and connect again.` : status === 429 ? `${name} has reached its limit for now. Try again later.` : status >= 500 ? `${name} is busy. Try again in a minute.` : `${name} could not answer (${status}).`,
});

async function askGemini(q: Question, ms: number): Promise<Answer> {
  const key = readSecret<{ key: string }>("assistant:gemini")?.key;
  if (!key) return { ok: false, text: "The Gemini key is missing. Run: npm run connect gemini" };
  const base = process.env.DAYLINE_GEMINI_URL ?? "https://generativelanguage.googleapis.com/v1beta";
  const body = JSON.stringify({ systemInstruction: { parts: [{ text: q.system }] }, contents: [{ role: "user", parts: [{ text: withSchema(q) }] }], generationConfig: { responseMimeType: "application/json" } });
  let status = 0;
  // The lighter model stands in while the first one is busy.
  for (const model of ["gemini-flash-latest", "gemini-flash-lite-latest"]) {
    try {
      const res = await http(`${base}/models/${model}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body }, ms / 2);
      status = res.status;
      if (res.ok) {
        const answer = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        return read("Gemini", answer.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "");
      }
      // Google reports a bad key as 400.
      if (status === 400 && /api key/i.test(await res.text())) status = 401;
    } catch {
      status = 503;
    }
    if (status < 500 && status !== 429) break;
  }
  return trouble("Gemini", status);
}

async function askServer(config: AssistantConfig, q: Question, ms: number): Promise<Answer> {
  const name = config.id === "local" ? "The model on this computer" : "The service";
  const saved = config.id === "other" ? readSecret<{ key: string; url: string }>("assistant:other") : undefined;
  // The key belongs to the address it was given for, and goes nowhere else.
  const key = saved?.url === config.url ? saved?.key : undefined;
  const messages = [{ role: "system", content: q.system }, { role: "user", content: withSchema(q) }];
  const post = (extra: object) =>
    http(`${config.url}/chat/completions`, { method: "POST", headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify({ model: config.model, messages, ...extra }) }, ms);
  try {
    let res = await post({ response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: q.schema } } });
    // Not every service knows that setting. The question itself also asks for JSON.
    if (res.status === 400 || res.status === 422) res = await post({});
    if (!res.ok) return trouble(name, res.status);
    const answer = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return read(name, answer.choices?.[0]?.message?.content ?? "");
  } catch (error) {
    return { ok: false, text: error instanceof Error && error.name === "TimeoutError" ? `${name} took too long to answer. A smaller model may help.` : config.id === "local" ? "Ollama or LM Studio is not running. Open it, then try again." : "That service could not be reached." };
  }
}

export const ask = (config: AssistantConfig, q: Question, ms = WAIT): Promise<Answer> =>
  config.id === "claude" || config.id === "codex" ? askApp(config.id, q, ms) : config.id === "gemini" ? askGemini(q, ms) : askServer(config, q, ms);

/** Checks an address someone typed. A string is what is wrong with it. */
export function checkUrl(text: string): URL | string {
  let url: URL;
  try {
    url = new URL(text.trim().replace(/\/+$/, ""));
  } catch {
    return "That is not a web address. It usually ends in /v1.";
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isHere(url.href))) return "The address should start with https.";
  if (url.username || url.password || url.search) return "The address should not hold a name, password or key.";
  return url;
}

const LOCAL = (process.env.DAYLINE_LOCAL_AI ?? "http://127.0.0.1:11434/v1,http://127.0.0.1:1234/v1").split(",");
/** The models Ollama or LM Studio has ready. */
export async function findLocal(): Promise<{ url: string; models: string[] } | null> {
  for (const url of LOCAL)
    try {
      const list = (await (await http(`${url}/models`, {}, 3000)).json()) as { data?: { id: string }[] };
      const models = (list.data ?? []).map((m) => m.id).filter((id) => !/embed/i.test(id));
      if (models.length) return { url, models };
    } catch {
      // Not running: try the next one.
    }
  return null;
}

/** One small question with no personal data in it, to be sure it works before it is saved. */
export async function tryOut(config: AssistantConfig): Promise<string | null> {
  const r = await ask(config, { system: "You check a connection. Answer with JSON only.", text: "Reply with ready set to true.", schema: { type: "object", additionalProperties: false, required: ["ready"], properties: { ready: { type: "boolean" } } } }, 90_000);
  if (!r.ok) return r.text;
  return typeof r.value === "object" && r.value !== null && "ready" in r.value ? null : "It answered, but not in a way Dayline can use. Try another model.";
}

/** Connects one that needs no key. Null when it worked. */
export async function connectAssistant(id: AssistantId, model?: string): Promise<string | null> {
  const config: AssistantConfig = { id };
  if (id === "local") {
    const found = await findLocal();
    if (!found) return "Ollama or LM Studio is not running, or has no model yet. Open it, download a model, then try again.";
    if (model && !found.models.includes(model)) return `That model is not there. Ready to use: ${found.models.slice(0, 8).join(", ")}`;
    Object.assign(config, { url: found.url, model: model ?? found.models[0] });
  }
  const wrong = await tryOut(config);
  if (!wrong) saveAssistant(config);
  return wrong;
}
