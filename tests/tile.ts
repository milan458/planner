import type { Page } from "@playwright/test";

export const MAP_HOST = "tiles.openfreemap.org";
/** Stands in for the map service: it answers as it does, with empty map squares. */
export const pretendMap = (page: Page) =>
  page.route(`https://${MAP_HOST}/**`, (r) =>
    new URL(r.request().url()).pathname === "/planet"
      ? r.fulfill({ json: { tilejson: "3.0.0", tiles: [`https://${MAP_HOST}/planet/test/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: 14 }, headers: { "access-control-allow-origin": "*" } })
      : r.fulfill({ body: Buffer.alloc(0), contentType: "application/x-protobuf", headers: { "access-control-allow-origin": "*" } }),
  );
