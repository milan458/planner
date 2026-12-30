import { cleanCheckin, saveCheckin } from "@/lib/data/checkin";
import { addDays } from "@/lib/date";
import { load } from "@/lib/server";

export async function PUT(request: Request) {
  // A page on another site cannot send this type without asking first, and is never allowed to.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const body = (await request.json().catch(() => null)) as { date?: unknown; checkin?: unknown } | null;
  const { db, now } = load();
  const checkin = cleanCheckin(body?.checkin);
  // Yesterday is allowed: the page may have been left open over midnight.
  if (!checkin || (body?.date !== now.date && body?.date !== addDays(now.date, -1))) return new Response(null, { status: 400 });
  saveCheckin(db, body.date as string, checkin);
  return new Response(null, { status: 204 });
}
