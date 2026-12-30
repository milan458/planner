import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";
import { inHome } from "@/lib/db/paths";

const project = join(import.meta.dirname, "..");
const node = process.execPath;
const jobs = {
  sync: { args: ["--disable-warning=ExperimentalWarning", "--import", "tsx", join(project, "sync", "cli.ts"), "sync"], log: "schedule-sync.log" },
  dashboard: { args: [join(project, "scripts", "next.mjs"), "start"], log: "schedule-dashboard.log" },
};
type Job = keyof typeof jobs;
const names = Object.keys(jobs) as Job[];
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const logs = () => {
  mkdirSync(inHome("logs"), { recursive: true });
  return inHome("logs");
};

/** Mac: launchd runs a missed hour as soon as the computer wakes. */
export function launchAgent(job: Job) {
  const { args, log } = jobs[job];
  const file = xml(join(logs(), log));
  const env = ["DAYLINE_HOME", "DAYLINE_PORT"].filter((k) => process.env[k]).map((k) => `<key>${k}</key><string>${xml(process.env[k]!)}</string>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>dayline.${job}</string>
<key>ProgramArguments</key><array>${[node, ...args].map((a) => `<string>${xml(a)}</string>`).join("")}</array>
<key>WorkingDirectory</key><string>${xml(project)}</string>
<key>EnvironmentVariables</key><dict>${env}</dict>
<key>RunAtLoad</key><true/>
${job === "sync" ? "<key>StartInterval</key><integer>3600</integer>" : "<key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>30</integer>"}
<key>StandardOutPath</key><string>${file}</string>
<key>StandardErrorPath</key><string>${file}</string>
</dict></plist>
`;
}

/** Windows: starts at sign-in, and runs a missed hour when the computer is back. */
export function windowsTask(job: Job) {
  const user = xml(`${process.env.USERDOMAIN ?? ""}\\${userInfo().username}`);
  const hourly = `<TimeTrigger><StartBoundary>2026-01-01T00:07:00</StartBoundary><Repetition><Interval>PT1H</Interval></Repetition></TimeTrigger>`;
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
<Triggers><LogonTrigger><UserId>${user}</UserId></LogonTrigger>${job === "sync" ? hourly : ""}</Triggers>
<Principals><Principal id="Author"><UserId>${user}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
<Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable><ExecutionTimeLimit>${job === "sync" ? "PT2H" : "PT0S"}</ExecutionTimeLimit><RestartOnFailure><Interval>PT1M</Interval><Count>3</Count></RestartOnFailure></Settings>
<Actions Context="Author"><Exec><Command>wscript.exe</Command><Arguments>"${xml(inHome(`${job}.vbs`))}"</Arguments><WorkingDirectory>${xml(project)}</WorkingDirectory></Exec></Actions>
</Task>
`;
}

/** Runs the job without a black window appearing every hour. */
export function hiddenRunner(job: Job) {
  const { args, log } = jobs[job];
  const command = `cmd /c ""${node}" ${args.map((a) => `"${a}"`).join(" ")} >> "${join(logs(), log)}" 2>&1"`;
  return `Set shell = CreateObject("WScript.Shell")\r\nshell.CurrentDirectory = "${project}"\r\nWScript.Quit shell.Run("${command.replace(/"/g, '""')}", 0, True)\r\n`;
}

const agentPath = (job: Job) => join(homedir(), "Library", "LaunchAgents", `dayline.${job}.plist`);
const domain = () => `gui/${userInfo().uid}`;

export function isScheduled(): "yes" | "no" | "outdated" | "unsupported" {
  if (process.platform === "darwin") {
    if (names.some((j) => !existsSync(agentPath(j)))) return "no";
    if (names.some((j) => readFileSync(agentPath(j), "utf8") !== launchAgent(j))) return "outdated";
    return names.every((j) => spawnSync("launchctl", ["print", `${domain()}/dayline.${j}`]).status === 0) ? "yes" : "no";
  }
  if (process.platform === "win32") {
    if (names.some((j) => spawnSync("schtasks", ["/Query", "/TN", `Dayline\\${j}`]).status !== 0)) return "no";
    return names.every((j) => existsSync(inHome(`${j}.vbs`)) && readFileSync(inHome(`${j}.vbs`), "utf8") === hiddenRunner(j)) ? "yes" : "outdated";
  }
  return "unsupported";
}

export function schedule() {
  if (!["darwin", "win32"].includes(process.platform)) {
    console.log(`Dayline can set up its schedule on Mac and Windows. On Linux, add this line with crontab -e:\n\n7 * * * * cd "${project}" && "${node}" ${jobs.sync.args.map((a) => `"${a}"`).join(" ")}\n`);
    return false;
  }
  if (!existsSync(join(project, ".next", "BUILD_ID"))) {
    console.log("Building the dashboard first. This takes about a minute.");
    execFileSync(node, [join(project, "scripts", "next.mjs"), "build"], { cwd: project, stdio: "inherit" });
  }
  for (const job of names) {
    if (process.platform === "darwin") {
      mkdirSync(join(homedir(), "Library", "LaunchAgents"), { recursive: true });
      writeFileSync(agentPath(job), launchAgent(job));
      spawnSync("launchctl", ["bootout", `${domain()}/dayline.${job}`]);
      execFileSync("launchctl", ["bootstrap", domain(), agentPath(job)], { stdio: "inherit" });
    } else {
      writeFileSync(inHome(`${job}.vbs`), hiddenRunner(job));
      const file = inHome(`${job}.xml`);
      writeFileSync(file, `\ufeff${windowsTask(job)}`, "utf16le");
      execFileSync("schtasks", ["/Create", "/F", "/TN", `Dayline\\${job}`, "/XML", file], { stdio: "inherit" });
      rmSync(file);
      execFileSync("schtasks", ["/Run", "/TN", `Dayline\\${job}`], { stdio: "inherit" });
    }
  }
  return true;
}

export function unschedule() {
  for (const job of names) {
    if (process.platform === "darwin") {
      spawnSync("launchctl", ["bootout", `${domain()}/dayline.${job}`]);
      rmSync(agentPath(job), { force: true });
    } else if (process.platform === "win32") {
      spawnSync("schtasks", ["/End", "/TN", `Dayline\\${job}`]);
      spawnSync("schtasks", ["/Delete", "/F", "/TN", `Dayline\\${job}`]);
      rmSync(inHome(`${job}.vbs`), { force: true });
    }
  }
}
