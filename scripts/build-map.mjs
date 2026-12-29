// Projects the three region panels once, so the browser downloads plain SVG paths and no map library.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoAlbersUsa, geoConicConformal, geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import { tsImport } from "tsx/esm/api";
const require = createRequire(import.meta.url);
const read = (p) => JSON.parse(readFileSync(require.resolve(p)));
const { bases } = await tsImport("../src/data/bases.ts", import.meta.url);
const world = read("world-atlas/countries-50m.json"), us = read("us-atlas/states-10m.json");
const land = feature(world, world.objects.countries), states = feature(us, us.objects.states);
const box = (w, s, e, n) => ({ type: "MultiPoint", coordinates: [[w, s], [e, s], [e, n], [w, n], [(w + e) / 2, n], [(w + e) / 2, s]] });
const r = (n) => Math.round(n * 10) / 10;
const inside = ([x, y], [a, b, c, d]) => x >= a && y >= b && x <= c && y <= d;
const draw = (proj, clip, geo) => geoPath(proj.clipExtent(clip)).digits(1)(geo) || "";
const FIPS = "01AL02AK04AZ05AR06CA08CO09CT10DE11DC12FL13GA15HI16ID17IL18IN19IA20KS21KY22LA23ME24MD25MA26MI27MN28MS29MO30MT31NE32NV33NH34NJ35NM36NY37NC38ND39OH40OK41OR42PA44RI45SC46SD47TN48TX49UT50VT51VA53WA54WV55WI56WY".match(/\d\d../g).reduce((o, x) => (o[x.slice(0, 2)] = x.slice(2), o), {});

const usP = geoAlbersUsa().fitExtent([[8, 8], [612, 392]], states), usPath = geoPath(usP).digits(1);
const carP = geoMercator().fitExtent([[432, 392], [616, 466]], box(-84, 16.6, -64.5, 23.4));
const euP = geoConicConformal().rotate([-12, 0]).parallels([38, 55]).fitExtent([[4, 4], [476, 466]], box(-9, 36, 36, 55.5));
const paP = geoMercator().fitExtent([[4, 4], [356, 466]], box(119, 12.5, 146.5, 42.5));
// Each area that can carry a count gets its own path, so it can be shaded. Everything else is one shape per panel.
const KEY = { "United Kingdom": "GB", Germany: "DEU", Italy: "IT", Spain: "ES", France: "FR", Belgium: "BE", Netherlands: "NL", Turkey: "TR", Japan: "JP", "South Korea": "KR", Philippines: "PH", Guam: "GU", Taiwan: "TW" };
const west = (ring) => ring.every(([lon, lat]) => lat < 29 && lon < 131); // the Ryukyus, counted apart from the rest of Japan
const split = (f) => f.properties.name !== "Japan" ? [[KEY[f.properties.name] ?? null, f]] : [["JP", false], ["OK-JP", true]].map(([k, w]) => [k, { ...f, geometry: { type: "MultiPolygon", coordinates: f.geometry.coordinates.filter((p) => west(p[0]) === w) } }]);
const parts = land.features.flatMap(split), rest = { type: "FeatureCollection", features: parts.filter(([k]) => !k).map(([, f]) => f) };
const shapes = (proj, clip) => Object.fromEntries(parts.filter(([k]) => k).map(([k, f]) => [k, draw(proj, clip, f)]).filter(([, d]) => d));
const usShapes = Object.fromEntries(states.features.filter((f) => FIPS[f.id]).map((f) => [FIPS[f.id], usPath(f)]).filter(([, d]) => d));
const E = [[0, 0], [480, 470]], P = [[0, 0], [360, 470]];
const panels = {
  americas: { w: 620, h: 470, land: "", shapes: usShapes, inset: draw(carP, [[428, 388], [620, 470]], land), insetBox: [428, 388, 192, 82] },
  europe: { w: 480, h: 470, land: draw(euP, E, rest), shapes: shapes(euP, E) },
  pacific: { w: 360, h: 470, land: draw(paP, P, rest), shapes: shapes(paP, P) },
};
const points = {};
for (const b of bases) {
  const p = [b.lon, b.lat];
  let q = b.region === "americas" ? (usP(p) ?? carP.clipExtent(null)(p)) : (b.region === "europe" ? euP : paP).clipExtent(null)(p);
  const lim = b.region === "americas" ? [0, 0, 620, 470] : b.region === "europe" ? [0, 0, 480, 470] : [0, 0, 360, 470];
  points[b.id] = q && inside(q, lim) ? q.map(r) : null; // null = off this map, listed under it instead
}
const areas = {};
for (const f of states.features) { const c = usPath.centroid(f), k = FIPS[f.id]; if (k && isFinite(c[0])) areas[k] = { region: "americas", name: f.properties.name, x: r(c[0]), y: r(c[1]) }; }
for (const [k, name, reg, lon, lat] of [["GB", "United Kingdom", "europe", -1.5, 52.8], ["DEU", "Germany", "europe", 10.2, 51.1], ["IT", "Italy", "europe", 12.3, 42.8], ["ES", "Spain", "europe", -3.7, 40], ["FR", "France", "europe", 2.4, 46.8], ["BE", "Belgium", "europe", 4.7, 50.7], ["NL", "Netherlands", "europe", 5.6, 52.2], ["TR", "Turkey", "europe", 33, 39], ["JP", "Japan", "pacific", 138, 36.3], ["OK-JP", "Okinawa", "pacific", 128, 26.6], ["KR", "South Korea", "pacific", 127.9, 36.6], ["PH", "Philippines", "pacific", 121.2, 15.6], ["GU", "Guam", "pacific", 144.8, 13.5], ["TW", "Taiwan", "pacific", 121, 23.8]]) {
  const q = (reg === "europe" ? euP : paP)([lon, lat]); areas[k] = { region: reg, name, x: r(q[0]), y: r(q[1]) };
}
writeFileSync(new URL("../src/data/map.json", import.meta.url), JSON.stringify({ panels, points, areas }));
console.log("off map:", Object.keys(points).filter((k) => !points[k]).join(", "), "| areas", Object.keys(areas).length, "| open schools", bases.filter((b) => !b.closed).flatMap((b) => b.schools).length);
