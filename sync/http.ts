// Every request to a brand goes through here, so waiting, retrying and giving up work one way.

/** The key or sign-in no longer works. Only the user can fix this. */
export class AuthError extends Error {}
/** The brand is down or asked us to slow down. Nothing is lost; try again later. */
export class LaterError extends Error {
  constructor(message: string, readonly retryAt: number | null = null) {
    super(message);
  }
}

/** Lets the tests stand in for a brand, and only from this same computer. */
export function baseUrl(name: string, real: string) {
  const test = process.env[`DAYLINE_TEST_${name}`];
  return test && /^http:\/\/127\.0\.0\.1:\d+$/.test(test) ? test : real;
}
const local = (url: string) => new URL(url).hostname === "127.0.0.1";
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const lastCall = new Map<string, number>();
type Options = RequestInit & { /** At least this long between requests to one host. */ gapMs?: number };

export async function request(url: string, { gapMs = 0, ...init }: Options = {}): Promise<Response> {
  const { hostname } = new URL(url);
  const pace = local(url) ? 0.002 : 1;
  for (let attempt = 1; ; attempt++) {
    const due = (lastCall.get(hostname) ?? 0) + gapMs * pace - Date.now();
    if (due > 0) await wait(due);
    lastCall.set(hostname, Date.now());

    let res: Response | null = null;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
    } catch {
      if (attempt === 3) throw new LaterError(`Could not reach ${hostname}.`);
    }
    if (res?.status === 429) {
      const seconds = retrySeconds(res);
      if (attempt === 3 || seconds > 60) throw new LaterError(`${hostname} asked us to slow down.`, Date.now() + seconds * 1000);
      await wait(seconds * 1000 * pace);
      continue;
    }
    if (res && res.status < 500) return res;
    if (attempt === 3) throw new LaterError(`${hostname} is having trouble (${res?.status}).`);
    await wait(3000 * 3 ** (attempt - 1) * pace);
  }
}

function retrySeconds(res: Response) {
  const after = res.headers.get("retry-after");
  const n = Number(after ?? res.headers.get("x-ratelimit-reset") ?? 60);
  if (Number.isFinite(n)) return Math.max(1, n);
  const date = Date.parse(after ?? "");
  return Number.isNaN(date) ? 60 : Math.max(1, (date - Date.now()) / 1000);
}

/** Never includes the address or the answer: either can hold something private. */
export function refused(res: Response, brand: string) {
  if (res.status === 401 || res.status === 403) return new AuthError(`${brand} did not accept the saved sign-in.`);
  return new Error(`${brand} answered with an error (${res.status}).`);
}
