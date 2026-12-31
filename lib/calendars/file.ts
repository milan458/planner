// The planned sessions as an iCal file, which Google, Apple and Outlook can all import.
import type { PlanSession } from "@/lib/data/types";
import { addDays } from "@/lib/date";
import { distance, type Units } from "@/lib/format";
import { hoursNeeded } from ".";
import { OWN_UID } from "./parse";

const escape = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
/** Lines may hold 75 bytes. A longer one goes on after a line break and a space. */
function fold(line: string) {
  const out: string[] = [];
  let now = "";
  for (const ch of line) {
    if (Buffer.byteLength(now + ch) > (out.length ? 74 : 75)) {
      out.push(now);
      now = "";
    }
    now += ch;
  }
  return [...out, now].join("\r\n ");
}
const utc = (ms: number) => `${new Date(ms).toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
const day = (date: string) => date.replaceAll("-", "");

export function planFile(sessions: PlanSession[], units: Units, now: number) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dayline//Training plan//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Dayline"];
  for (const s of sessions) {
    const about = [
      s.distanceM ? `${distance(s.distanceM, units)} ${units}` : null,
      s.targetHr ? `Aim for about ${s.targetHr} bpm` : null,
      s.note,
      ...(s.exercises ?? []).map((e) => `${e.name}: ${e.sets} x ${e.low} to ${e.high}`),
    ].filter(Boolean).join("\n");
    lines.push("BEGIN:VEVENT", `UID:${OWN_UID}${s.planId ?? "hand"}-${s.id}@dayline.local`, `DTSTAMP:${utc(now)}`,
      // Higher each time, so importing again replaces the older copy.
      `SEQUENCE:${Math.floor(now / 60_000)}`);
    if (s.time == null) lines.push(`DTSTART;VALUE=DATE:${day(s.date)}`, `DTEND;VALUE=DATE:${day(addDays(s.date, 1))}`, "TRANSP:TRANSPARENT");
    else {
      const start = new Date(`${s.date}T00:00:00`).setHours(Math.floor(s.time), Math.round((s.time % 1) * 60));
      lines.push(`DTSTART:${utc(start)}`, `DTEND:${utc(start + Math.round(hoursNeeded(s) * 60) * 60_000)}`);
    }
    lines.push(`SUMMARY:${escape(s.title)}`, ...(about ? [`DESCRIPTION:${escape(about)}`] : []), "END:VEVENT");
  }
  return `${[...lines, "END:VCALENDAR"].map(fold).join("\r\n")}\r\n`;
}
