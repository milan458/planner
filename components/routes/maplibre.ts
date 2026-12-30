// Loaded on demand, only when a map is shown. The worker is served from this app, not a CDN.
import { setWorkerUrl } from "maplibre-gl";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

export { AttributionControl, LngLatBounds, Map, Marker, NavigationControl } from "maplibre-gl";
