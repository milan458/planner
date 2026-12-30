// Runs Next.js reachable from this computer only, with its telemetry off.
// A wrapper rather than inline env vars so the same scripts work on Windows.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const [command, ...rest] = process.argv.slice(2);
const bin = createRequire(import.meta.url).resolve("next/dist/bin/next");
const host = command === "build" ? [] : ["--hostname", "127.0.0.1"];

const child = spawn(process.execPath, [bin, command, ...rest, ...host], {
  stdio: "inherit",
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 1));
