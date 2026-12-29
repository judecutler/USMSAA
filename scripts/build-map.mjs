// Turns Natural Earth and Census outlines into one small world, so the map needs no outside service.
//   src/data/world.json  outlines as shared, delta-coded arcs. Loaded only when a map is about to be seen. unpackWorld() in components/WorldMap.tsx reads it.
//   src/data/map.json    the places members can live in: name and a point. Small, because every page uses it.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoArea, geoCentroid } from "d3-geo";
import { tsImport } from "tsx/esm/api";
const require = createRequire(import.meta.url), read = (p) => JSON.parse(readFileSync(require.resolve(p)));
const { bases } = await tsImport("../src/data/bases.ts", import.meta.url);
const Q = 1000, RAD = Math.PI / 180, nearest = (x, y) => bases.reduce((m, b) => Math.min(m, Math.hypot((x - b.lon) * Math.cos(y * RAD), y - b.lat)), 1e9);
// Coastlines keep their detail near a community, where people zoom in, and lose it elsewhere. Arcs are thinned once, so neighbours still meet.
const slack = ([x, y]) => { const d = nearest(x, y); return d < .5 ? .003 : d < 1.5 ? .008 : d < 5 ? .025 : d < 12 ? .06 : .14; };
const off = ([x, y], [ax, ay], [bx, by]) => { const c = Math.cos(ay * RAD), dx = (bx - ax) * c, dy = by - ay, px = (x - ax) * c, py = y - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, (px * dx + py * dy) / l)) : 0; return Math.hypot(px - t * dx, py - t * dy); };
function thin(arc) {
  const keep = new Set([0, arc.length - 1]), todo = [[0, arc.length - 1]];
  while (todo.length) {
    const [i, j] = todo.pop(); let worst = 1, at = 0;
    for (let k = i + 1; k < j; k++) { const d = off(arc[k], arc[i], arc[j]) / slack(arc[k]); if (d > worst) { worst = d; at = k; } }
    if (at) { keep.add(at); todo.push([i, at], [at, j]); }
  }
  return arc.filter((_, k) => keep.has(k));
}
// Russia and Fiji run past 180 degrees. Keep counting instead of jumping back to -180, or they'd be drawn across the whole world.
const steady = (a) => { let add = 0; return a.map(([x, y], i) => { if (i) { const d = x - a[i - 1][0]; if (d > 180) add -= 360; else if (d < -180) add += 360; } return [x + add, y]; }); };
const unpack = ({ arcs, transform: { scale: [sx, sy], translate: [tx, ty] } }) => arcs.map((a) => { let x = 0, y = 0; return steady(a.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty])); });
const polys = (g) => (g.type === "Polygon" ? [g.arcs] : g.arcs ?? []), ringOf = (arcs, r) => steady(r.flatMap((i, n) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return n ? a.slice(1) : a; }));

const KEY = { "United Kingdom": "GB", Germany: "DEU", Italy: "IT", Spain: "ES", France: "FR", Belgium: "BE", Netherlands: "NL", Turkey: "TR", Japan: "JP", "South Korea": "KR", Philippines: "PH", Guam: "GU", Taiwan: "TW" };
const FIPS = "01AL02AK04AZ05AR06CA08CO09CT10DE11DC12FL13GA15HI16ID17IL18IN19IA20KS21KY22LA23ME24MD25MA26MI27MN28MS29MO30MT31NE32NV33NH34NJ35NM36NY37NC38ND39OH40OK41OR42PA44RI45SC46SD47TN48TX49UT50VT51VA53WA54WV55WI56WY".match(/\d\d../g).reduce((o, x) => (o[x.slice(0, 2)] = x.slice(2), o), {});
const USA = "United States of America", world = read("world-atlas/countries-10m.json"), us = read("us-atlas/states-10m.json"), wa = unpack(world), ua = unpack(us);
const countries = world.objects.countries.geometries.filter((g) => g.type && g.properties.name !== "Antarctica"), states = us.objects.states.geometries.filter((g) => FIPS[g.id]);
// An arc used by two shapes is a border. One used once is a coast.
const count = (gs) => { const n = new Map(); for (const g of gs) for (const i of polys(g).flat(2)) n.set(i < 0 ? ~i : i, (n.get(i < 0 ? ~i : i) ?? 0) + 1); return n; };
const cn = count(countries), sn = count(states), usEdge = new Set(countries.filter((g) => g.properties.name === USA).flatMap((g) => polys(g).flat(2).map((i) => (i < 0 ? ~i : i))).filter((i) => cn.get(i) > 1));
const usLand = [...usEdge].flatMap((i) => wa[i].slice(1).map((b, k) => [wa[i][k], b])); // where the US meets Canada and Mexico: drawn from the world file only
const west = (r) => r.every(([x, y]) => y < 29 && x < 131); // the Ryukyus, counted apart from the rest of Japan

const out = [], ids = new Map(), kind = [[], []]; // kind: coast arcs, border arcs
const use = (src, i) => { const n = i < 0 ? ~i : i, id = src + n; if (!ids.has(id)) {
  const raw = (src === "w" ? wa : ua)[n], a = thin(raw), q = a.map((p) => p.map((v) => Math.round(v * Q))), d = []; let px = 0, py = 0; q.forEach(([x, y], k) => { if (k && k < q.length - 1 && x === px && y === py) return; d.push(x - px, y - py); px = x; py = y; });
  ids.set(id, out.length); const dup = src === "u" && sn.get(n) === 1 && [raw[0], raw[raw.length >> 1], raw.at(-1)].every((p) => usLand.some(([s, e]) => off(p, s, e) < .12));
  if (!dup) kind[(src === "w" ? cn : sn).get(n) > 1 ? 1 : 0].push(out.length); out.push(d); }
  const m = ids.get(id); return i < 0 ? ~m : m; };
const shape = (src, g, k, name, only) => {
  const arcs = src === "w" ? wa : ua, keep = polys(g).filter((p) => { const r = ringOf(arcs, p[0]), xs = r.map((q) => q[0]), ys = r.map((q) => q[1]); return (!only || only(r)) && (Math.max(...xs) - Math.min(...xs) > .35 || Math.max(...ys) - Math.min(...ys) > .35 || nearest(xs[0], ys[0]) < 1.2 || polys(g).length === 1); });
  const main = keep.map((p) => { const c = ringOf(arcs, p[0]); return { type: "Polygon", coordinates: [c] }; }).map((p) => ({ p, a: Math.min(geoArea(p), 4 * Math.PI - geoArea(p)) })).sort((a, b) => b.a - a.a)[0];
  return keep.length ? { k, name, size: main.a, at: geoCentroid(main.p).map((v) => +v.toFixed(2)), a: keep.map((p) => p.map((r) => r.map((i) => use(src, i)))) } : null;
};
const land = [], areas = [];
for (const g of countries) {
  const name = g.properties.name, k = KEY[name]; if (name === USA) continue;
  if (k === "JP") areas.push(shape("w", g, k, "Japan", (r) => !west(r)), shape("w", g, "OK-JP", "Okinawa", west)); else (k ? areas : land).push(shape("w", g, k, name));
}
for (const i of usEdge) use("w", i);
for (const g of states) areas.push(shape("u", g, FIPS[g.id], g.properties.name));
const HAND = { FR: [2.4, 46.8], "OK-JP": [127.95, 26.5], GB: [-1.5, 52.8], JP: [138, 36.3], AK: [-152.5, 64.5], HI: [-155.5, 19.6], MI: [-84.7, 43.5], LA: [-92.4, 31], FL: [-81.6, 28.2] }, home = new Set(["Iceland", "Portugal", "Bahrain", "Panama", "Cuba", "Puerto Rico"]), unnamed = new Set(["W. Sahara", "Somaliland"]);
const spots = Object.fromEntries(areas.map((s) => [s.k, { name: s.name, at: HAND[s.k] ?? s.at }]));
// Names on the map: [name, lon, lat, zoom it appears at].
const names = [["United States", -98.5, 39.5, 0], ...land.filter(Boolean).filter((s) => (s.size > .004 || home.has(s.name)) && !unnamed.has(s.name)).map((s) => [s.name, ...s.at, home.has(s.name) ? 2 : s.size > .05 ? 1 : s.size > .015 ? 2.2 : 3.2]), ...areas.map((s) => [s.name, ...spots[s.k].at, FIPS[us.objects.states.geometries.find((g) => FIPS[g.id] === s.k)?.id] ? (s.size > .004 ? 3.6 : s.size > .001 ? 4.4 : 5.4) : s.size > .003 ? 1.6 : 3])];
const dir = new URL("../src/data/", import.meta.url), pack = (s) => ({ ...(s.k ? { k: s.k, n: s.name } : {}), a: s.a });
const file = JSON.stringify({ q: Q, arcs: out, coast: kind[0], border: kind[1], land: land.filter(Boolean).map(pack), areas: areas.map(pack), names });
writeFileSync(new URL("world.json", dir), file); writeFileSync(new URL("map.json", dir), JSON.stringify({ areas: spots }));
console.log("world.json", Math.round(file.length / 1024) + " KB |", out.length, "arcs,", out.reduce((n, a) => n + a.length / 2, 0), "points |", areas.length, "areas,", names.length, "names");
