import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** A throwaway home with a pretend clipboard and a pretend browser that always presses Allow. */
export function makeHome() {
  const dir = mkdtempSync(join(tmpdir(), "dayline-test-"));
  const bin = mkdtempSync(join(tmpdir(), "dayline-bin-"));
  const clipboard = join(bin, "clipboard");
  writeFileSync(clipboard, "");
  const script = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  script("xclip", `case "$*" in *-o*) cat "${clipboard}";; *) cat > "${clipboard}";; esac`);
  script("xdg-open", `curl -sL --noproxy '*' "$1" > /dev/null`);
  const env: NodeJS.ProcessEnv = { ...process.env, DAYLINE_HOME: dir, DAYLINE_DEMO: undefined, PATH: `${bin}${delimiter}${process.env.PATH}`, TZ: "America/New_York", NODE_OPTIONS: "", DAYLINE_PORT: "1" };

  const start = (...args: string[]) => spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "--import", "tsx", "sync/cli.ts", ...args], { env });
  return {
    dir, env, start,
    copy: (text: string) => writeFileSync(clipboard, text),
    clipboard: () => readFileSync(clipboard, "utf8"),
    file: (...p: string[]) => join(dir, ...p),
    run: (...args: string[]) =>
      new Promise<{ code: number | null; out: string }>((done) => {
        const child = start(...args);
        let out = "";
        child.stdout.on("data", (d) => (out += String(d)));
        child.stderr.on("data", (d) => (out += String(d)));
        child.on("exit", (code) => done({ code, out }));
      }),
    query<T>(sql: string, file = join(dir, "dayline.sqlite")) {
      if (!existsSync(file)) return [];
      const db = new DatabaseSync(file, { readOnly: true });
      try {
        return db.prepare(sql).all().map((r) => ({ ...r })) as T[];
      } finally {
        db.close();
      }
    },
    /** Every stored reading, for comparing before and after. */
    dump() {
      return ["daily", "sleep", "workout", "route_point"].map((t) => this.query<object>(`SELECT * FROM ${t} ORDER BY 1, 2`));
    },
  };
}
