// Dates are plain "YYYY-MM-DD" strings and times are local wall-clock strings.
// Doing the arithmetic in UTC keeps daylight-saving changes out of it.

const DAY = 86_400_000;
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const addDays = (date: string, n: number) => new Date(utc(date) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY);
/** 0 is Monday. */
export const weekday = (date: string) => (new Date(utc(date)).getUTCDay() + 6) % 7;
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
/** The first day of the month `n` months away. */
export const addMonths = (date: string, n: number) => {
  const [y = 0, m = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
};
/** Every date from `from` to `to`, both included. */
export const dateRange = (from: string, to: string) =>
  Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));
export const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(utc(v)) && addDays(v, 0) === v;

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(utc(date)));
export const longDate = (date: string) => format(date, { weekday: "long", month: "long", day: "numeric" });
export const shortDate = (date: string) => format(date, { month: "short", day: "numeric" });
export const monthDay = (date: string) => format(date, { month: "long", day: "numeric" });
export const monthName = (date: string) => format(date, { month: "long" });

/** Hour of the day, as a fraction, from a local ISO timestamp. */
export const hourOf = (iso: string) => Number(iso.slice(11, 13)) + Number(iso.slice(14, 16)) / 60;

/** 14.33 becomes "2:20 PM". */
export function clock(hour: number) {
  const minutes = ((Math.round(hour * 60) % 1440) + 1440) % 1440;
  const h = Math.floor(minutes / 60);
  return `${((h + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** An instant written as local time at the given offset, for example "2026-12-30T06:53:00-05:00". */
export function toLocalIso(ms: number, offsetMinutes = -new Date(ms).getTimezoneOffset()) {
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${new Date(ms + offsetMinutes * 60_000).toISOString().slice(0, 19)}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
