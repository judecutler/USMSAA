import { test } from "node:test";
import assert from "node:assert/strict";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import world from "../src/data/world.json";
import map from "../src/data/map.json";
import { bases } from "../src/data/bases";
import { schools } from "../src/data/schools";
import { sampleAreas } from "../src/data/sample";
import { areaList, areaName, CLUSTER, heatLayers, schoolLayers, schoolPoints } from "../src/components/RegionMap";
import { collect, emptyStyle, NEAR_Z, regionBox, tileLayers, unpackWorld, type Tone } from "../src/components/WorldMap";
import { find, index } from "../src/lib/search";
import type { StoredResult } from "../src/lib/archive-types";

const w = unpackWorld(world as never), polygons = new Map(w.areas.features.map((f) => [f.properties.k as string, f.geometry.coordinates as [number, number][][][]]));
const inside = ([x, y]: number[], ring: [number, number][]) => ring.reduce((on, [ax, ay], i) => { const [bx, by] = ring[(i || ring.length) - 1]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !on : on; }, false);
/** Pixels between two places at a zoom, on the 512px-tile Mercator the map uses. */
const px = (a: { lat: number; lon: number }, b: { lat: number; lon: number }, z: number) => { const s = 512 * 2 ** z, y = (l: number) => Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360)) / (2 * Math.PI); return s * Math.hypot((a.lon - b.lon) / 360, y(a.lat) - y(b.lat)); };

test("every community has real coordinates inside its region's frame", () => {
  for (const b of bases) { const [x0, y0, x1, y1] = regionBox[b.region]; assert.ok(b.lon > x0 && b.lon < x1 && b.lat > y0 && b.lat < y1, b.id); }
});
test("every community can be zoomed until it stands alone, with room for a finger, using only our own map", () => {
  assert.ok(NEAR_Z > CLUSTER.clusterMaxZoom + 1); // past this zoom nothing is grouped
  for (const b of bases) for (const c of bases) if (b !== c) assert.ok(px(b, c, NEAR_Z) >= 30, `${b.id} and ${c.id}`);
});
test("every place a member can live has a shape and a name, and the outlines are closed and small", () => {
  for (const k of Object.keys(sampleAreas)) assert.ok(polygons.has(k), k); for (const [k, name] of areaList) if (k !== "ZZ") { assert.ok(polygons.has(k), k); assert.equal(areaName(k), name); } assert.equal(polygons.size, 65);
  for (const f of [...w.land.features, ...w.areas.features]) for (const p of f.geometry.coordinates as number[][][][]) for (const r of p) { assert.deepEqual(r[0], r.at(-1)); assert.ok(r.every(([, y]) => Math.abs(y) <= 90) && r.every(([x], i) => !i || Math.abs(x - r[i - 1][0]) < 60), "nothing leaps across the world"); }
  assert.ok(JSON.stringify(world).length < 350_000); assert.ok(JSON.stringify(map).length < 5_000);
});
test("places sit where they should: Berlin in Germany, Kadena in Okinawa and not in Japan's count, Richmond in Virginia", () => {
  const at = (p: number[]) => [...polygons].filter(([, m]) => m.some((q) => inside(p, q[0]) && !q.slice(1).some((h) => inside(p, h)))).map(([k]) => k);
  assert.deepEqual(at([13.4, 52.5]), ["DEU"]); assert.deepEqual(at([127.8, 26.36]), ["OK-JP"]); assert.deepEqual(at([139.5, 35.9]), ["JP"]); assert.deepEqual(at([-77.5, 37.5]), ["VA"]); assert.deepEqual(at([-30, 40]), []);
});
test("the year and the filters decide which schools are on the map, and the chosen one is never hidden in a group", () => {
  const ids = (y: number, f: "" | "open" | "closed" = "", c = "") => { const d = schoolPoints(y, f, c); return { rest: d.rest.features.map((q) => q.properties.id), chosen: d.chosen.features.map((q) => q.properties) }; };
  const now = ids(2026, "", "sasebo"); assert.equal(now.rest.length, bases.length - 1); assert.ok(!now.rest.includes("sasebo")); assert.equal(now.chosen[0].name, "E.J. King MHS"); assert.equal(now.chosen[0].icon, "sel-open");
  assert.ok(!ids(1980).rest.includes("kadena") && ids(1981).rest.includes("kadena")); assert.ok(ids(2012, "open").rest.includes("heidelberg") && !ids(2013, "open").rest.includes("heidelberg") && ids(2013, "closed").rest.includes("heidelberg"));
  assert.equal(ids(2026, "closed").rest.length, bases.filter((b) => b.closed).length); assert.equal(ids(2026, "closed", "sasebo").chosen.length, 0);
  const icons = new Set(schoolPoints(2026, "", "").rest.features.map((q) => q.properties.icon)); assert.deepEqual([...icons].sort(), ["closed", "open"]);
});
test("both maps, and the street layers used on the live site, are valid MapLibre styles", () => {
  const tone = new Proxy({}, { get: () => "rgb(1, 2, 3)" }) as Tone, base = emptyStyle(tone, w), geo = (x = {}) => ({ type: "geojson" as const, data: collect([]) as never, ...x });
  const style = { ...base, sources: { ...base.sources, schools: geo(CLUSTER), chosen: geo(), tiny: geo({ promoteId: "k" }), me: geo(), omt: { type: "vector" as const, url: "https://tiles.openfreemap.org/planet" } }, layers: [...base.layers, ...tileLayers(tone), ...heatLayers(tone), ...schoolLayers(tone)] };
  assert.deepEqual(validateStyleMin(style as never).map((e) => e.message), []);
});
test("search finds schools by name, base or nickname, and competitions in the archive", () => {
  const r = (x: Partial<StoredResult>): StoredResult => ({ id: "x", series: "far-east", activity: "mun", year: 2004, kind: "award", school: "ej-king-middle-high", src: "s", state: "approved", ...x });
  const rows = index({ members: [], posts: [], news: [], scholarships: [], results: [r({ event: "Best delegate", name: "Pat Example" }), r({ id: "y", kind: "team", place: 1 }), r({ id: "z", state: "pending", activity: "chess" }), r({ id: "w", series: null, activity: "track" })] }), top = (q: string) => find(rows, q)[0];
  for (const q of ["E.J. King", "king mhs", "Sasebo", "cobras", "Darby"]) assert.equal(top(q)?.href, "/schools/ej-king-middle-high", q); assert.equal(top("sasebo").sub, "Sasebo, Japan"); assert.ok(top("Garmisch").href.startsWith("/schools/garmisch"));
  const hrefs = new Set(rows.filter((x) => x.group === "Schools").map((x) => x.href)); for (const s of schools.filter((x) => x.level === "high" || x.level === "unit")) assert.ok(hrefs.has("/schools/" + s.id), s.id);
  const a = rows.filter((x) => x.group === "Archive"); assert.equal(a.length, 1); assert.deepEqual([a[0].title, a[0].sub, a[0].href], ["2004 Far East Model UN", "Won by E.J. King MHS", "/archive/far-east-mun-2004"]); assert.equal(top("pat example").group, "Archive"); assert.equal(top("mun 2004").group, "Archive");
});
