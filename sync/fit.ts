import { Decoder, Stream } from "@garmin/fitsdk";
import { unzipSync } from "fflate";
import type { RawPoint } from "./types";

type Record = { timestamp?: Date; positionLat?: number; positionLong?: number; enhancedAltitude?: number; altitude?: number };
const DEGREES = 180 / 2 ** 31;

/** The GPS track in a FIT, GPX or TCX file, or in a ZIP holding one. Empty when it was recorded without GPS. */
export function fileTrack(bytes: Uint8Array): RawPoint[] {
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const file = zipped ? Object.entries(unzipSync(bytes)).find(([name]) => /\.(fit|gpx|tcx)$/i.test(name))?.[1] : bytes;
  if (!file?.length) throw new Error("the download was empty");
  const start = new TextDecoder().decode(file.subarray(0, 2000));
  if (/<(\w+:)?(gpx|TrainingCenterDatabase)\b/.test(start)) return xmlTrack(new TextDecoder().decode(file));
  return fitTrack(file);
}

/** GPX and TCX, which Garmin returns for workouts that were uploaded that way. */
function xmlTrack(xml: string): RawPoint[] {
  const points: RawPoint[] = [];
  let first: number | null = null;
  for (const [, attributes, body] of xml.matchAll(/<(?:\w+:)?(?:trkpt|Trackpoint)\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?(?:trkpt|Trackpoint)>/g)) {
    const inside = (tag: string) => new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>\\s*([^<]+)`).exec(body!)?.[1];
    const lat = Number(/\blat="([^"]+)"/.exec(attributes!)?.[1] ?? inside("LatitudeDegrees") ?? NaN);
    const lon = Number(/\blon="([^"]+)"/.exec(attributes!)?.[1] ?? inside("LongitudeDegrees") ?? NaN);
    const at = Date.parse(inside("time") ?? inside("Time") ?? "");
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Number.isNaN(at)) continue;
    first ??= at;
    const ele = Number(inside("ele") ?? inside("AltitudeMeters") ?? NaN);
    points.push({ lat, lon, t: (at - first) / 1000, ele: Number.isFinite(ele) ? ele : null });
  }
  return points;
}

function fitTrack(bytes: Uint8Array): RawPoint[] {
  const decoder = new Decoder(Stream.fromByteArray([...bytes]));
  if (!decoder.isFIT()) throw new Error("the download was not a workout file");
  const records = (decoder.read().messages as { recordMesgs?: Record[] }).recordMesgs ?? [];
  const first = records.find((r) => r.timestamp)?.timestamp;
  if (!first) return [];
  return records.flatMap((r) =>
    r.timestamp && r.positionLat != null && r.positionLong != null
      ? [{ lat: r.positionLat * DEGREES, lon: r.positionLong * DEGREES, t: (r.timestamp.getTime() - first.getTime()) / 1000, ele: r.enhancedAltitude ?? r.altitude ?? null }]
      : [],
  );
}
