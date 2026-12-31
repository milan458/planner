import type { Metadata } from "next";
import { deleteCalendar, disconnectAssistant, setMode } from "./actions";
import { ConnectAssistant, ConnectCalendar, Reconnect, SettingsForm, SyncButton } from "@/components/sources/Forms";
import { Screen } from "@/components/shell/Screen";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { span12, span4, span8 } from "@/components/ui/spans";
import { assistantIds, assistants } from "@/lib/assistant";
import { readAssistant } from "@/lib/assistant/run";
import { calendarHelp, readCalendars } from "@/lib/calendars";
import { clock, daysBetween, hourOf, shortDate } from "@/lib/date";
import { load } from "@/lib/server";
import { sourceIds, sources, type SourceId } from "@/lib/sources";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "Sources" };

type Row = { id: SourceId; state: string; last_success: string | null; newest_reading: string | null; key_expiry: string | null; message: string | null; progress: string | null };
const WARN_DAYS = 14;

export default function SourcesPage() {
  const { demo, db, settings, now } = load();
  const rows = db.all<Row>("SELECT * FROM source ORDER BY connected_at, id");
  const when = (iso: string | null) => (iso ? `${iso.slice(0, 10) === now.date ? "Today" : shortDate(iso.slice(0, 10))}, ${clock(hourOf(iso))}` : "Not yet");

  const list = rows.map((r) => {
    const left = r.key_expiry ? daysBetween(now.date, r.key_expiry) : null;
    const expiring = left != null && left <= WARN_DAYS;
    const stale = !demo && r.newest_reading != null && Date.now() - Date.parse(r.newest_reading) > 36 * 3_600_000;
    const broken = r.state === "reconnect";
    const progress = r.progress ? (JSON.parse(r.progress) as { until?: string; target: string }) : null;
    const loading = progress?.until && progress.until > progress.target ? Math.round((daysBetween(progress.until, now.date) / daysBetween(progress.target, now.date)) * 100) : null;
    const fix = broken
      ? `${r.message ?? ""} ${sources[r.id].fix}`.trim()
      : expiring
        ? `The key ${left < 0 ? "has expired" : `expires in ${plural(left, "day")}`}. ${sources[r.id].fix}`
        : (r.message ?? (stale ? "No new readings for over 36 hours. Open the brand’s phone app so the device uploads." : loading != null ? `Loading your history: ${loading}% so far.` : null));
    return { ...r, broken, urgent: broken || expiring, fix, warn: broken || expiring || stale || r.message != null };
  });
  const helper = readAssistant();
  const calendars = readCalendars(db);
  const attention = list.filter((r) => r.warn).length;
  const verdict = !rows.length ? "Nothing connected." : attention ? `${plural(attention, "source")} ${attention === 1 ? "needs" : "need"} a look.` : "All connected.";
  const fact = demo ? "These are sample readings." : rows.length ? "Everything stays on this computer." : "Pick your device below.";
  const rest = sourceIds.filter((id) => demo || !rows.some((r) => r.id === id));

  return (
    <Screen verdict={demo ? "Sample data." : verdict} fact={demo ? "Connect a device to see your own." : fact}>
      <Card label="Connections" note={rows.length > 0 && !demo ? <SyncButton /> : undefined} className={span12}>
        {rows.length === 0 && <p className="text-mut">No device is connected yet. Until one is, the other screens stay empty, or you can look around with sample data.</p>}
        <ul className="flex flex-col">
          {list.map((r) => (
            <li key={r.id} className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-x-5 gap-y-2 border-t border-line py-3 first:border-0 max-wide:grid-cols-2 max-phone:grid-cols-1">
              <div>
                <h3 className="num text-lg">{sources[r.id].name}</h3>
                <p className="text-xs text-mut">{sources[r.id].via}</p>
              </div>
              <dl>
                <dt className="text-xs text-mut">Last successful update</dt>
                <dd>{when(r.last_success)}</dd>
              </dl>
              <dl>
                <dt className="text-xs text-mut">Newest reading</dt>
                <dd>{when(r.newest_reading)}</dd>
              </dl>
              <div className="order-last col-span-full flex items-start gap-2.5 text-[13px]">
                {demo ? <Chip>Sample</Chip> : <Chip tone={r.warn ? "warn" : "good"}>{r.broken ? "Reconnect" : r.warn ? "Check" : "Working"}</Chip>}
                <p className={`max-w-[75ch] self-center ${r.warn ? "" : "text-mut"}`}>{demo ? "A pretend watch, for looking around." : (r.fix ?? "Nothing to do.")}</p>
              </div>
              {demo ? <span /> : <Reconnect id={r.id} urgent={r.urgent} />}
            </li>
          ))}
        </ul>
      </Card>

      <Card label="Settings" note={demo ? "For the sample only" : undefined} className={span8}>
        <SettingsForm settings={settings} connected={demo ? [] : rows.map((r) => r.id)} />
      </Card>

      <Card label={demo || !rows.length ? "Connect a device" : "Add another"} className={`${span4} max-wide:col-span-12! max-phone:col-span-1!`}>
        <p className="text-[13px] text-mut">Type one of these in a terminal, in the Dayline folder. You sign in on the brand’s own page.</p>
        <ul className="flex flex-col">
          {rest.map((id) => (
            <li key={id} className="border-t border-line py-2 first:border-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <b>{sources[id].name}</b>
                <code className="font-mono text-xs text-cream">npm run connect {id}</code>
              </div>
              <p className="text-xs text-mut">{sources[id].gives}</p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-mut">Strava is not supported, because its terms limit storing your data. Connect the watch itself.</p>
        {process.env.DAYLINE_DEMO !== "1" && (
          <form action={setMode} className="mt-auto">
            <input type="hidden" name="mode" value={demo ? "real" : "demo"} />
            <Button type="submit" variant="ghost">
              {demo ? "Show my own data" : "Show sample data"}
            </Button>
          </form>
        )}
      </Card>

      <Card label="Your calendar" note={calendars.length > 0 && !demo && !rows.length ? <SyncButton /> : "Optional"} className={span12}>
        <div id="calendars" className="flex scroll-mt-20 flex-col gap-1">
          <p className="max-w-[80ch]">See your own events beside your workouts, with a warning when the two overlap. Dayline reads them every time it syncs and never changes them.</p>
          <p className="max-w-[80ch] text-[13px] text-mut">Only names and times are kept, on this computer. They are not sent to the assistant.</p>
        </div>
        {calendars.length > 0 && (
          <ul className="flex flex-col">
            {calendars.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-line py-3">
                <div className="min-w-0">
                  <h3 className="num text-lg break-words">{c.name}</h3>
                  <p className={`max-w-[75ch] text-[13px] ${c.message ? "" : "text-mut"}`}>
                    {c.message ? `${c.message} ` : ""}Last read: {when(c.last_success)}
                  </p>
                </div>
                {demo ? (
                  <Chip>Sample</Chip>
                ) : (
                  <form action={deleteCalendar} className="flex items-center gap-2.5">
                    <Chip tone={c.message ? "warn" : "good"}>{c.message ? "Check" : "Working"}</Chip>
                    <input type="hidden" name="id" value={c.id} />
                    <Button type="submit" variant="ghost">
                      Remove<span className="sr-only"> {c.name}</span>
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <dl className="grid grid-cols-3 gap-5 border-t border-line pt-3 max-wide:grid-cols-1 max-wide:gap-2">
          {calendarHelp.map((h) => (
            <div key={h.name}>
              <dt>
                <a href={h.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                  {h.name}
                </a>
              </dt>
              <dd className="text-[13px] text-mut">{h.steps}</dd>
            </div>
          ))}
        </dl>
        <ConnectCalendar />
        <p className="text-xs text-mut">The link works like a key, so it is taken from your clipboard and kept in the private file. Dayline then clears the clipboard.</p>
      </Card>

      <Card label="Assistant" note="Optional" className={span12}>
        <div id="assistant" className="flex scroll-mt-20 flex-col gap-1">
          <p className="max-w-[80ch]">Connect an AI you already use, to add things to your Calendar, ask about your data and change a plan in your own words. Dayline works without one.</p>
          <p className="max-w-[80ch] text-[13px] text-mut">It is asked only when you press Ask, on Today or Plan. It then gets what you wrote and what is planned, never your name or your health readings. Dayline looks up the numbers itself. Its answers count toward your own plan or bill with that company.</p>
        </div>
        <ul className="flex flex-col">
          {assistantIds.map((id) => (
            <li key={id} className="grid grid-cols-[160px_1fr_auto] items-center gap-x-5 gap-y-2 border-t border-line py-3 first:border-0 max-phone:grid-cols-1">
              <h3 className="num text-lg">{assistants[id].name}</h3>
              <p className="max-w-[75ch] text-[13px] text-mut">
                {assistants[id].how}
                {helper?.id === id && helper.model ? ` Now using ${helper.model}.` : ""}
              </p>
              {helper?.id === id ? (
                <form action={disconnectAssistant} className="flex items-center gap-2.5">
                  <Chip tone="good">Connected</Chip>
                  <Button type="submit" variant="ghost">
                    Disconnect
                  </Button>
                </form>
              ) : assistants[id].button ? (
                <ConnectAssistant id={id} />
              ) : (
                <code className="font-mono text-xs text-cream">npm run connect {id}</code>
              )}
            </li>
          ))}
        </ul>
        <p className="text-xs text-mut">The last two need a key, so they are connected in a terminal, in the Dayline folder. The key is never typed into this page.</p>
      </Card>
    </Screen>
  );
}
