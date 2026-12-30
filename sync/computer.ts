// The few things that differ between Mac, Windows and Linux.
import { spawn, spawnSync } from "node:child_process";

const { platform } = process;

export function readClipboard(): string {
  const [cmd, args] =
    platform === "darwin" ? ["pbpaste", []] : platform === "win32" ? ["powershell", ["-NoProfile", "-Command", "Get-Clipboard -Raw"]] : ["xclip", ["-selection", "clipboard", "-o"]];
  const { stdout, error } = spawnSync(cmd as string, args as string[], { encoding: "utf8" });
  if (error) throw new Error("Could not read the clipboard on this computer.");
  return (stdout ?? "").trim();
}

export function clearClipboard() {
  if (platform === "darwin") spawnSync("pbcopy", { input: "" });
  else if (platform === "win32") spawnSync("powershell", ["-NoProfile", "-Command", "Set-Clipboard -Value ' '"]);
  else spawnSync("xclip", ["-selection", "clipboard"], { input: "", stdio: ["pipe", "ignore", "ignore"] });
}

/** Only ever an https page, or this computer. */
export function openPage(url: string) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "https:" && hostname !== "127.0.0.1") throw new Error("Refusing to open an address that is not secure.");
  const [cmd, args] = platform === "darwin" ? ["open", [url]] : platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  const child = spawn(cmd as string, args as string[], { stdio: "ignore", detached: true });
  child.on("error", () => console.log(`Open this page yourself: ${url}`));
  child.unref();
}
