import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { inHome } from "@/lib/db/paths";
import type { SourceId } from "@/lib/sources";

type Owner = SourceId | `assistant:${string}` | `calendar:${string}`;

export const secretsPath = () => inHome("secrets.json");

function readAll(): Record<string, unknown> {
  return existsSync(secretsPath()) ? (JSON.parse(readFileSync(secretsPath(), "utf8")) as Record<string, unknown>) : {};
}
export const readSecret = <T>(id: Owner) => readAll()[id] as T | undefined;

/** Written whole to a second file, then swapped in, so a crash cannot leave half a file. */
export function writeSecret(id: Owner, value: object | null) {
  const next = `${secretsPath()}.new`;
  // Without a value the entry goes: JSON leaves out what is undefined.
  writeFileSync(next, JSON.stringify({ ...readAll(), [id]: value ?? undefined }, null, 2), { mode: 0o600 });
  if (process.platform === "win32") execFileSync("icacls", [next, "/inheritance:r", "/grant:r", `${process.env.USERNAME}:F`], { stdio: "ignore" });
  else chmodSync(next, 0o600);
  renameSync(next, secretsPath());
}
