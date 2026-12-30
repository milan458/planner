// Runs Next.js reachable from this computer only, with its telemetry off,
// and without the notice about the built-in SQLite module being marked experimental.
// A wrapper rather than inline env vars so the same scripts work on Windows.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const [command, ...rest] = process.argv.slice(2);
const bin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const host = command === "build" ? [] : ["--hostname", "127.0.0.1", ...(rest.includes("--port") ? [] : ["--port", process.env.DAYLINE_PORT ?? "4321"])];

const child = spawn(process.execPath, [bin, command, ...rest, ...host], {
  stdio: "inherit",
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --disable-warning=ExperimentalWarning`.trim() },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 1));
