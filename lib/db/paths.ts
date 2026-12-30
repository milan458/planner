import { chmodSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Everything personal lives here, outside the project folder and outside git. */
export function home() {
  const dir = process.env.DAYLINE_HOME ?? join(homedir(), ".dayline");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (process.platform !== "win32") chmodSync(dir, 0o700);
  return dir;
}
export const inHome = (...parts: string[]) => join(home(), ...parts);
