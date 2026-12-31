import type { StyleSpecification } from "maplibre-gl";

const HOST = "https://tiles.openfreemap.org";
const wide = (a: number, b: number, c: number) => ["interpolate", ["exponential", 1.5], ["zoom"], 10, a, 14, b, 18, c] as never;
const road = (...kinds: string[]) => ["match", ["get", "class"], kinds, true, false] as never;

/**
 * A dark map drawn for Night. The shapes come from OpenFreeMap, which needs no key
 * and is meant for use in websites and apps. The colours and choices here are Dayline's own.
 */
export const night: StyleSpecification = {
  version: 8,
  glyphs: `${HOST}/fonts/{fontstack}/{range}.pbf`,
  sources: {
    map: {
      type: "vector", url: `${HOST}/planet`,
      attribution: '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    },
  },
  layers: [
    { id: "ground", type: "background", paint: { "background-color": "#0B0F1C" } },
    { id: "green", type: "fill", source: "map", "source-layer": "landcover", filter: ["match", ["get", "class"], ["wood", "grass", "wetland"], true, false], paint: { "fill-color": "#10201F", "fill-opacity": 0.8 } },
    { id: "park", type: "fill", source: "map", "source-layer": "park", paint: { "fill-color": "#11231F", "fill-opacity": 0.7 } },
    { id: "water", type: "fill", source: "map", "source-layer": "water", paint: { "fill-color": "#14264D" } },
    { id: "stream", type: "line", source: "map", "source-layer": "waterway", paint: { "line-color": "#14264D", "line-width": wide(0.5, 1.5, 6) } },
    { id: "building", type: "fill", source: "map", "source-layer": "building", minzoom: 14, paint: { "fill-color": "#161C2E" } },
    { id: "path", type: "line", source: "map", "source-layer": "transportation", minzoom: 13, filter: road("path", "track"), paint: { "line-color": "#39435F", "line-width": wide(0.5, 1, 3), "line-dasharray": [2, 1.5] } },
    { id: "rail", type: "line", source: "map", "source-layer": "transportation", minzoom: 12, filter: road("rail", "transit"), paint: { "line-color": "#262E45", "line-width": wide(0.5, 1, 2) } },
    { id: "street", type: "line", source: "map", "source-layer": "transportation", minzoom: 12, filter: road("minor", "service", "tertiary"), layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#29324B", "line-width": wide(0.4, 2, 14) } },
    { id: "main", type: "line", source: "map", "source-layer": "transportation", filter: road("secondary", "primary", "trunk", "motorway"), layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#36415F", "line-width": wide(0.8, 3, 20) } },
    { id: "street-name", type: "symbol", source: "map", "source-layer": "transportation_name", minzoom: 14, layout: { "symbol-placement": "line", "text-field": ["coalesce", ["get", "name:latin"], ["get", "name"]], "text-font": ["Noto Sans Regular"], "text-size": 11 }, paint: { "text-color": "#8E99B8", "text-halo-color": "#0B0F1C", "text-halo-width": 1.5 } },
    { id: "place", type: "symbol", source: "map", "source-layer": "place", filter: ["match", ["get", "class"], ["city", "town", "village", "suburb", "neighbourhood"], true, false], layout: { "text-field": ["coalesce", ["get", "name:latin"], ["get", "name"]], "text-font": ["Noto Sans Regular"], "text-size": ["match", ["get", "class"], "city", 15, "town", 13, 12], "text-max-width": 8 }, paint: { "text-color": "#B8C2DC", "text-halo-color": "#0B0F1C", "text-halo-width": 1.5 } },
  ],
};
