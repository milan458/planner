"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibre, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { still } from "@/components/motion";
import type { RouteSegment } from "@/lib/views/route";

type Props = { segments: RouteSegment[]; label: string; /** A place on the route to point out. */ marker?: [number, number] | null; className?: string };

const collection = (segments: RouteSegment[]) => ({
  type: "FeatureCollection" as const,
  features: segments.map((s) => ({ type: "Feature" as const, properties: { color: s.color }, geometry: { type: "LineString" as const, coordinates: s.line } })),
});

function dot(className: string) {
  const el = document.createElement("div");
  el.className = `map-dot ${className}`;
  return el;
}

/** The route on OpenStreetMap, darkened to suit Night. Without WebGL, the route alone. */
export function RouteMap({ segments, label, marker, className = "" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre>(null);
  const pointer = useRef<Marker>(null);
  const [flat, setFlat] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let live = true;
    import("./maplibre")
      .then(({ Map, Marker, LngLatBounds, AttributionControl, NavigationControl }) => {
        if (!live) return;
        const line = segments.flatMap((s) => s.line);
        const bounds = line.reduce((b, p) => b.extend(p), new LngLatBounds(line[0]!, line[0]!));
        const m = new Map({
          container: box.current!,
          bounds,
          fitBoundsOptions: { padding: 44, maxZoom: 16 },
          attributionControl: false,
          cooperativeGestures: true,
          fadeDuration: still() ? 0 : 200,
          style: {
            version: 8,
            sources: {
              osm: {
                type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19,
                attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
              },
            },
            layers: [
              { id: "ground", type: "background", paint: { "background-color": "#0B0F1C" } },
              // Swapping the brightness ends turns the light map dark.
              { id: "osm", type: "raster", source: "osm", paint: { "raster-brightness-min": 0.82, "raster-brightness-max": 0.03, "raster-saturation": -0.85, "raster-contrast": 0.1, "raster-opacity": 0.75 } },
            ],
          },
        });
        map.current = m;
        m.addControl(new AttributionControl({ compact: false }));
        m.addControl(new NavigationControl({ showCompass: false }), "top-right");
        // The route itself is drawn from this computer, so it stays without the internet.
        m.on("error", () => live && setOffline(true));
        m.on("load", () => {
          m.addSource("route", { type: "geojson", data: collection(segments) });
          const layout = { "line-cap": "round" as const, "line-join": "round" as const };
          m.addLayer({ id: "glow", type: "line", source: "route", layout, paint: { "line-color": "#4C7DFF", "line-width": 14, "line-blur": 12, "line-opacity": 0.6 } });
          m.addLayer({ id: "route", type: "line", source: "route", layout, paint: { "line-color": ["get", "color"], "line-width": 4 } });
          new Marker({ element: dot("map-start") }).setLngLat(line[0]!).addTo(m);
          new Marker({ element: dot("map-end") }).setLngLat(line.at(-1)!).addTo(m);
          box.current!.dataset.ready = "true";
        });
        pointer.current = new Marker({ element: dot("map-here") }).setLngLat(line[0]!);
      })
      .catch(() => live && setFlat(true));
    return () => {
      live = false;
      map.current?.remove();
      map.current = null;
    };
    // The map is rebuilt for a new route by its key; see the callers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!map.current || !pointer.current) return;
    if (marker) pointer.current.setLngLat(marker).addTo(map.current);
    else pointer.current.remove();
  }, [marker]);

  if (flat) return <FlatRoute segments={segments} label={label} className={className} />;
  return (
    <div className={`relative flex overflow-hidden rounded-[14px] bg-[#0B0F1C] ${className}`}>
      <div ref={box} role="region" aria-label={label} className="route-map flex-1" />
      {offline && <p role="status" className="absolute top-2 left-2 rounded-lg bg-bg/80 px-2.5 py-1.5 text-xs text-mut">Map images did not load. Your route is still shown.</p>}
    </div>
  );
}

function FlatRoute({ segments, label, className }: { segments: RouteSegment[]; label: string; className: string }) {
  const all = segments.flatMap((s) => s.line);
  const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  // Degrees of longitude shrink toward the poles.
  const squeeze = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
  const scale = 180 / Math.max((x1 - x0) * squeeze, y1 - y0, 1e-6);
  const at = ([x, y]: [number, number]) => `${(100 + (x - (x0 + x1) / 2) * squeeze * scale).toFixed(1)} ${(100 - (y - (y0 + y1) / 2) * scale).toFixed(1)}`;
  return (
    <div className={`flex flex-col items-center justify-center rounded-[14px] bg-[#0B0F1C] p-3 ${className}`}>
      <svg data-flat viewBox="0 0 200 200" role="img" aria-label={label} className="min-h-0 w-full flex-1 fill-none">
        {segments.map((s, i) => (
          <path key={i} d={`M${s.line.map(at).join("L")}`} stroke={s.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </svg>
      <p className="text-xs text-mut">Map images need WebGL, which this browser has turned off.</p>
    </div>
  );
}

