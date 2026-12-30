import { createServer } from "node:http";
import { openPage } from "./computer";

export const PORT = 43123;

/**
 * Opens the brand's own sign-in page and waits for it to send the browser back
 * to this computer. The password is typed there and never seen here.
 */
export function signIn(page: URL, state: string, name: string): Promise<string> {
  page.searchParams.set("state", state);
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
      if (url.pathname !== "/callback") return void res.writeHead(404).end();
      const code = url.searchParams.get("code");
      const ok = url.searchParams.get("state") === state && code;
      // A wrong state is not from the page we opened: ignore it and keep waiting.
      if (url.searchParams.get("state") !== state) return void res.writeHead(400).end("This link did not come from Dayline.");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "referrer-policy": "no-referrer" });
      res.end(`<!doctype html><title>Dayline</title><body style="font:18px system-ui;background:#05070f;color:#f3f5fa;padding:15vh 10vw">${ok ? `${name} is connected. You can close this page.` : `${name} was not connected. You can close this page and try again.`}`);
      finish(ok ? null : new Error(`${name} was not connected, because Allow was not chosen.`), code);
    });
    const timer = setTimeout(() => finish(new Error(`No answer from ${name} in 5 minutes. Run connect again.`), null), 300_000);
    const finish = (error: Error | null, code: string | null) => {
      clearTimeout(timer);
      server.close();
      server.closeAllConnections();
      if (error) reject(error);
      else resolve(code!);
    };
    server.on("error", () => reject(new Error(`Port ${PORT} is in use by another program. Close it, then run connect again.`)));
    server.listen(PORT, "127.0.0.1", () => openPage(page.toString()));
  });
}
