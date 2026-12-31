import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { after, test } from "node:test";
import { makeHome } from "./setup";

// A home of its own, set before the code that reads it is loaded.
const home = makeHome();
const bin = mkdtempSync(join(tmpdir(), "dayline-ai-"));
const seen = join(bin, "seen");
process.env.DAYLINE_HOME = home.dir;
process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;

const app = (name: string, body: string) => {
  writeFileSync(join(bin, name), `#!${process.execPath}\nconst fs = require("fs"); const args = process.argv.slice(2);\nconst input = () => fs.readFileSync(0, "utf8");\nconst log = (x) => fs.appendFileSync(${JSON.stringify(seen)}, JSON.stringify(x) + "\\n");\n${body}`);
  chmodSync(join(bin, name), 0o755);
};
const log = () => readFileSync(seen, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { args: string[]; input: string; files: string[]; cwd: string });

const requests: { url: string; auth?: string; key?: string; body: { model?: string; response_format?: object; messages?: { content: string }[] } }[] = [];
let reply = (_: (typeof requests)[number]): [number, unknown] => [200, {}];
const server = createServer(async (req, res) => {
  let text = "";
  for await (const chunk of req) text += String(chunk);
  if (req.url === "/v1/models") return res.end(JSON.stringify({ data: [{ id: "nomic-embed-text" }, { id: "small-model" }] }));
  if (req.url === "/moved/chat/completions") return res.writeHead(307, { location: "/v1/chat/completions" }).end();
  const r = { url: req.url!, auth: req.headers.authorization, key: req.headers["x-goog-api-key"] as string | undefined, body: JSON.parse(text || "{}") };
  requests.push(r);
  const [status, body] = reply(r);
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
process.env.DAYLINE_LOCAL_AI = `http://127.0.0.1:9/v1,${origin}/v1`;
process.env.DAYLINE_GEMINI_URL = `${origin}/g`;
Object.assign(home.env, { DAYLINE_LOCAL_AI: process.env.DAYLINE_LOCAL_AI, DAYLINE_GEMINI_URL: process.env.DAYLINE_GEMINI_URL });
after(() => server.close());
const { ask, checkUrl, connectAssistant, findJson, readAssistant, saveAssistant, tryOut } = await import("../../lib/assistant/run");

const q = { system: "sys", text: "the question", schema: { type: "object" } };
const chat = (content: string) => ({ choices: [{ message: { content } }] });

test("Claude Code: signed in, every tool off, in an empty folder", async () => {
  app("claude", `if (args[0] === "auth") process.exit(0);
log({ args, input: input(), files: fs.readdirSync("."), cwd: process.cwd() });
console.log(JSON.stringify({ is_error: false, result: "Sure:\\n\`\`\`json\\n{\\"ready\\": true}\\n\`\`\`" }));`);
  assert.deepEqual(await ask({ id: "claude" }, q), { ok: true, value: { ready: true } });
  const { args, input, files, cwd } = log().at(-1)!;
  assert.equal(args[args.indexOf("--tools") + 1], "");
  assert.equal(args[args.indexOf("--disallowedTools") + 1], "*");
  for (const flag of ["--strict-mcp-config", "--safe-mode", "--no-session-persistence"]) assert.ok(args.includes(flag));
  assert.match(input, /the question/);
  assert.ok(!args.join(" ").includes("the question"), "what was typed is never part of the command");
  assert.deepEqual(files, []);
  assert.ok(!readdirSync(tmpdir()).includes(cwd.split("/").at(-1)!), "the folder is removed again");
  assert.equal(await connectAssistant("claude"), null);
  assert.deepEqual(readAssistant(), { id: "claude" });
});

test("Claude Code: signed out, failing, and nonsense are explained, and nothing is saved", async () => {
  saveAssistant(null);
  app("claude", `process.exit(1)`);
  assert.match((await connectAssistant("claude"))!, /not signed in.*claude auth login/);
  app("claude", `if (args[0] === "auth") process.exit(0); console.log(JSON.stringify({ is_error: true, result: "You've hit your usage limit" })); process.exit(1)`);
  assert.match((await connectAssistant("claude"))!, /usage limit/);
  app("claude", `if (args[0] === "auth") process.exit(0); console.log(JSON.stringify({ is_error: false, result: "I would love to help." }))`);
  assert.match((await connectAssistant("claude"))!, /could not read/);
  app("claude", `if (args[0] === "auth") process.exit(0); setTimeout(() => {}, 60000)`);
  const late = await ask({ id: "claude" }, q, 500);
  assert.ok(!late.ok && /too long/.test(late.text));
  assert.equal(readAssistant(), null);
});

test("Codex: read-only, tools off, and refused when they cannot be", async () => {
  const codex = (features: string) => app("codex", `if (args[0] === "login") process.exit(0);
if (args[0] === "features") { console.log(${JSON.stringify(features)}); process.exit(0); }
log({ args, input: input(), files: fs.readdirSync("."), cwd: process.cwd() });
fs.writeFileSync(args[args.indexOf("--output-last-message") + 1], '{"ready": true}');`);
  codex("shell_tool   stable  true\nunified_exec  stable  true\nother  stable true");
  assert.deepEqual(await ask({ id: "codex" }, q), { ok: true, value: { ready: true } });
  const { args, files } = log().at(-1)!;
  assert.equal(args[args.indexOf("--sandbox") + 1], "read-only");
  assert.deepEqual(args.filter((_, i) => args[i - 1] === "--disable"), ["shell_tool", "unified_exec"]);
  for (const flag of ["--ephemeral", "--ignore-user-config"]) assert.ok(args.includes(flag));
  assert.deepEqual(files, ["schema.json"]);
  codex("something_else  stable  true");
  assert.match((await connectAssistant("codex"))!, /cannot have its tools switched off/);
  app("codex", `process.exit(1)`);
  assert.match((await connectAssistant("codex"))!, /codex login/);
});

test("Gemini: the key goes from the clipboard to the private file, and a busy model has a stand-in", async () => {
  home.copy("AIza-not-a-real-key-1234567890");
  reply = (r) => (r.url.includes("flash-latest") ? [503, {}] : [200, { candidates: [{ content: { parts: [{ text: '{"ready": true}' }] } }] }]);
  const child = home.start("connect", "gemini", "--again");
  let out = "";
  child.stdout.on("data", (d) => (out += String(d)));
  assert.equal(await new Promise((done) => child.on("exit", done)), 0, out);
  assert.match(out, /Gemini is connected/);
  assert.doesNotMatch(out, /AIza/);
  assert.equal(home.clipboard(), "");
  assert.equal(requests.at(-1)!.key, "AIza-not-a-real-key-1234567890");
  assert.match(requests.at(-1)!.url, /flash-lite-latest/);
  assert.equal(statSync(home.file("secrets.json")).mode & 0o777, 0o600);
  assert.deepEqual(readAssistant(), { id: "gemini" });
  reply = () => [400, { error: { message: "API key not valid" } }];
  assert.match((await tryOut({ id: "gemini" }))!, /did not accept the key/);
});

test("a model on this computer: found without a key, and used without the setting it does not know", async () => {
  reply = (r) => (r.body.response_format ? [400, {}] : [200, chat('{"ready": true}')]);
  assert.equal(await connectAssistant("local"), null);
  assert.deepEqual(readAssistant(), { id: "local", url: `${origin}/v1`, model: "small-model" });
  assert.equal(requests.at(-1)!.auth, undefined);
  assert.match((await connectAssistant("local", "missing"))!, /not there. Ready to use: small-model/);
});

test("another service: its key goes only to its own address, and never follows a redirect", async () => {
  mkdirSync(home.dir, { recursive: true });
  const { writeSecret } = await import("../../sync/secrets");
  writeSecret("assistant:other", { key: "sk-test", url: `${origin}/v1` });
  reply = () => [200, chat('{"ready": true}')];
  assert.equal(await tryOut({ id: "other", url: `${origin}/v1`, model: "m" }), null);
  assert.equal(requests.at(-1)!.auth, "Bearer sk-test");
  await tryOut({ id: "other", url: `${origin}/else`, model: "m" });
  assert.equal(requests.at(-1)!.auth, undefined);
  const before = requests.length;
  assert.match((await tryOut({ id: "other", url: `${origin}/moved`, model: "m" }))!, /could not be reached/);
  assert.equal(requests.length, before);
  assert.equal(typeof checkUrl("http://example.com/v1"), "string");
  assert.equal(typeof checkUrl("https://u:p@example.com/v1"), "string");
  assert.equal(typeof checkUrl("nope"), "string");
  assert.ok(checkUrl("https://example.com/v1/") instanceof URL);
  assert.deepEqual(findJson('```json\n[{"a": 1}]\n```'), { a: 1 });
  assert.equal(findJson("none"), undefined);
});
