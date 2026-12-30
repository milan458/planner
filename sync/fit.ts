import { Decoder, Stream } from "@garmin/fitsdk";
import { unzipSync } from "fflate";
import type { RawPoint } from "./types";

type Record = { timestamp?: Date; positionLat?: number; positionLong?: number; enhancedAltitude?: number; altitude?: number };
const DEGREES = 180 / 2 ** 31;

/** The GPS track in a FIT file, or in a ZIP holding one. Empty when it was recorded without GPS. */
export function fitTrack(bytes: Uint8Array): RawPoint[] {
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const file = zipped ? Object.entries(unzipSync(bytes)).find(([name]) => /\.fit$/i.test(name))?.[1] : bytes;
  if (!file) return [];
  const decoder = new Decoder(Stream.fromByteArray([...file]));
  if (!decoder.isFIT()) return [];
  const records = (decoder.read().messages as { recordMesgs?: Record[] }).recordMesgs ?? [];
  const first = records.find((r) => r.timestamp)?.timestamp;
  if (!first) return [];
  return records.flatMap((r) =>
    r.timestamp && r.positionLat != null && r.positionLong != null
      ? [{ lat: r.positionLat * DEGREES, lon: r.positionLong * DEGREES, t: (r.timestamp.getTime() - first.getTime()) / 1000, ele: r.enhancedAltitude ?? r.altitude ?? null }]
      : [],
  );
}
