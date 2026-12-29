"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, MapGeoJSONFeature, MapMouseEvent } from "maplibre-gl";
import map from "@/data/map.json";
import { areaOf, baseById, bases, life, statusIn, THIS_YEAR, type Base, type Region, type Status } from "@/data/bases";
import { leadSchool } from "@/data/schools";
import { Link } from "@/lib/nav";
import { useApp, useLoad } from "@/lib/store";
import { BOLD, collect, FONT, point, Pop, regionBox, WorldMap, type Feature, type Features, type Kit, type Spot, type Tone } from "./WorldMap";

const areas = map.areas as unknown as Record<string, { name: string; at: Spot }>;
export const order: Region[] = ["americas", "europe", "pacific"];
export const areaName = (k: string | null) => (k ? k === "ZZ" ? "another country" : areas[k]?.name ?? k : "");
export const areaList = [...Object.entries(areas).map(([k, a]) => [k, a.name] as const).sort((a, b) => a[1].localeCompare(b[1])), ["ZZ", "Somewhere else"] as const];
const boxOf = (r: Region): [Spot, Spot] => { const [w, s, e, n] = regionBox[r]; return [[w, s], [e, n]]; };
/** The first view: everything on a wide screen, one region on a phone, where the whole world would be too small to use. */
const opening = (r: Region) => () => (innerWidth > 900 ? [[-124, 8], [168, 58]] as [Spot, Spot] : boxOf(r));
const show = (k: Kit, source: string, data: Features) => (k.map.getSource(source) as GeoJSONSource | undefined)?.setData(data as Parameters<GeoJSONSource["setData"]>[0]);
/** What's under a pointer or finger, nearest first. A finger gets a wider reach. */
function under(k: Kit, e: MapMouseEvent, layers: string[]): MapGeoJSONFeature | undefined {
  const r = k.touch ? 22 : 9, { x, y } = e.point, far = (f: MapGeoJSONFeature) => { const p = k.map.project((f.geometry as unknown as { coordinates: Spot }).coordinates); return Math.hypot(p.x - x, p.y - y); };
  return k.map.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers }).map((f) => ({ f, d: far(f) })).sort((a, b) => a.d - b.d)[0]?.f;
}

/** Darker means more members. Steps follow the square root, so small places still show a difference. */
export const step = (n: number, max: number) => (n ? Math.max(1, Math.ceil(5 * Math.sqrt(n / max))) : 0);
const state = (k: string, or: unknown) => ["coalesce", ["feature-state", k], or];
const x = (e: unknown) => e as ExpressionSpecification;
const TINY = ["GU", "OK-JP", "DC"]; // too small to see from far out, so they get a disc until you zoom in
export function heatLayers(t: Tone): LayerSpecification[] {
  const fill = x(["match", state("s", 0), 1, t.h1, 2, t.h2, 3, t.h3, 4, t.h4, 5, t.h5, t.land]), faded = x(["case", state("dim", false), .2, 1]), on = state("on", false);
  return [
    { id: "under-heat", type: "fill", source: "areas", paint: { "fill-color": fill, "fill-opacity": faded } },
    { id: "heat-on", type: "line", source: "areas", layout: { "line-join": "round" }, paint: { "line-color": t.sun, "line-width": x(["case", on, 3.5, 0]) } },
    { id: "heat-tiny", type: "circle", source: "tiny", maxzoom: 6, paint: { "circle-color": fill, "circle-opacity": x(["case", ["==", state("s", 0), 0], 0, faded]), "circle-stroke-opacity": x(["case", ["==", state("s", 0), 0], 0, 1]), "circle-radius": x(["case", on, 10, 8]), "circle-stroke-color": x(["case", on, t.sun, t.edge]), "circle-stroke-width": x(["case", on, 3, 1.5]) } },
    { id: "heat-me", type: "symbol", source: "me", layout: { "text-field": "You", "text-font": BOLD, "text-size": 15, "text-allow-overlap": true, "text-ignore-placement": true }, paint: { "text-color": t.onSun, "text-halo-color": t.sun, "text-halo-width": 4 } },
  ];
}
const tiny = collect(TINY.map((k) => point(areas[k].at, { k })));
export function HeatMap() {
  const { api, me } = useApp(), [counts] = useLoad((a) => a.areas(), {} as Record<string, number>), max = Math.max(5, ...Object.values(counts));
  const [kit, setKit] = useState<Kit | null>(null), [pop, setPop] = useState<{ k: string; at: Spot } | null>(null), [lit, setLit] = useState(0), now = useRef(counts); now.current = counts;
  const list = Object.entries(counts).sort((a, b) => b[1] - a[1]), low = (s: number) => Math.max(5, Math.floor(((s - 1) / 5) ** 2 * max) + 1), said = (k: string) => (now.current[k] ? `${now.current[k]} members` : "Fewer than 5 members");
  useEffect(() => { if (kit) for (const k of Object.keys(areas)) { const s = step(counts[k] ?? 0, max), v = { s, dim: !!lit && s !== lit }; kit.map.setFeatureState({ source: "areas", id: k }, v); if (TINY.includes(k)) kit.map.setFeatureState({ source: "tiny", id: k }, v); } }, [kit, counts, max, lit]);
  useEffect(() => { if (kit) show(kit, "me", collect(me?.area && areas[me.area] ? [point(areas[me.area].at, {})] : [])); }, [kit, me?.area]);
  useEffect(() => {
    if (!kit) return; const { map: m } = kit; let on = ""; m.setFilter("names", ["all", ["<=", ["get", "z"], ["zoom"]], ["!=", ["get", "name"], "United States"]] as never);
    const mark = (k: string) => { if (k === on) return; for (const [id, v] of [[on, false], [k, true]] as const) if (id) { m.setFeatureState({ source: "areas", id }, { on: v }); if (TINY.includes(id)) m.setFeatureState({ source: "tiny", id }, { on: v }); } on = k; m.getCanvas().style.cursor = k ? "pointer" : ""; };
    const at = (e: MapMouseEvent) => String((under(kit, e, ["heat-tiny"]) ?? m.queryRenderedFeatures(e.point, { layers: ["under-heat"] })[0])?.properties.k ?? "");
    const move = (e: MapMouseEvent) => { if (kit.touch) return; const k = at(e); mark(k); kit.tip(k ? [e.lngLat.lng, e.lngLat.lat] : null, areas[k]?.name, k ? said(k) : ""); }, out = () => { mark(""); kit.tip(null); };
    const tap = (e: MapMouseEvent) => { const k = at(e); mark(k); kit.tip(null); setPop(k ? { k, at: [e.lngLat.lng, e.lngLat.lat] } : null); };
    m.on("mousemove", move); m.on("mouseout", out); m.on("dragstart", out); m.on("click", tap); return () => { m.off("mousemove", move); m.off("mouseout", out); m.off("dragstart", out); m.off("click", tap); };
  }, [kit]);
  return <div><WorldMap label="World map shaded by how many members live in each place. The full list is under the map." start={opening("americas")} layers={heatLayers} ready={setKit}
    sources={{ tiny: { type: "geojson", data: tiny as never, promoteId: "k" }, me: { type: "geojson", data: collect([]) as never } }}>
    {kit && pop && <Pop kit={kit} at={pop.at} gap={8} onClose={() => setPop(null)}><b>{areas[pop.k].name}</b><p>{said(pop.k)}</p>{!!counts[pop.k] && <Link className="btn tiny" href="/members" onClick={() => { try { sessionStorage.setItem("area", pop.k); } catch { /* opens unfiltered */ } }}>See members here</Link>}</Pop>}</WorldMap>
    <div className="row" style={{ justifyContent: "space-between", margin: "16px 0 0", alignItems: "start" }}>
      <div className="scale" onPointerLeave={() => setLit(0)}>{[1, 2, 3, 4, 5].map((s) => <button key={s} onPointerEnter={() => setLit(s)} onFocus={() => setLit(s)} onBlur={() => setLit(0)} aria-label={`${low(s)} or more members`}><i className={"h" + s} />{low(s)}+</button>)}</div>
      <details className="plain"><summary>All {list.length} places</summary><ol>{list.map(([k, n]) => <li key={k}><span>{areaName(k)}</span><i style={{ width: `${(n / max) * 100}%` }} /><b>{n}</b></li>)}</ol></details></div>
    <p className="sample" style={{ margin: "12px 0 0" }}>{api.demo ? "Invented counts for the preview. " : ""}Members choose whether to be counted. A place needs five before it’s shaded.</p>
    <style>{`.plain{flex:0 1 420px}.plain ol{list-style:none;margin:0;padding:0;max-height:300px;overflow:auto;font-size:15px}.plain li{display:grid;grid-template-columns:130px minmax(0,1fr) 40px;gap:10px;align-items:center;padding:3px 0}.plain i{height:10px;background:var(--violet-ink)}.plain b{text-align:right}`}</style></div>;
}

const YEARS = Array.from({ length: THIS_YEAR - 1946 + 1 }, (_, i) => 1946 + i), dated = bases.filter((b) => life[b.id]);
const openIn = YEARS.map((y) => dated.filter((b) => { const l = life[b.id]; return y >= l.from && (!l.to || y < l.to); }).length), peak = Math.max(...openIn);
function Mark({ x, y, s, r }: { x: number; y: number; s: Status; r: number }) {
  if (s === "open") return <circle cx={x} cy={y} r={r} className="dot" />;
  if (s === "closed") return <path d={`M${x - r * .75} ${y - r * .75}L${x + r * .75} ${y + r * .75}M${x + r * .75} ${y - r * .75}L${x - r * .75} ${y + r * .75}`} className="x" />;
  return s === "unknown" ? <circle cx={x} cy={y} r={r * .45} className="un" /> : null;
}

const icon = (t: Tone, s: Status, big: boolean) => {
  const n = big ? 60 : 36, c = document.createElement("canvas"), g = c.getContext("2d")!, m = n / 2; c.width = c.height = n;
  if (big) { g.beginPath(); g.arc(m, m, 25, 0, 7); g.fillStyle = t.paper; g.fill(); g.lineWidth = 6; g.strokeStyle = t.violetInk; g.stroke(); }
  if (s === "open") { g.beginPath(); g.arc(m, m, big ? 14 : 13, 0, 7); g.fillStyle = t.sun; g.fill(); g.lineWidth = 3; g.strokeStyle = t.onSun; g.stroke(); }
  else if (s === "closed") for (const [w, col] of [[10, t.land], [4.5, t.gone]] as const) { g.beginPath(); g.moveTo(m - 9, m - 9); g.lineTo(m + 9, m + 9); g.moveTo(m + 9, m - 9); g.lineTo(m - 9, m + 9); g.lineCap = "round"; g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
  else { g.beginPath(); g.arc(m, m, 6, 0, 7); g.fillStyle = t.gone; g.fill(); }
  return g.getImageData(0, 0, n, n);
};
const schoolIcons = (t: Tone) => ({ room: new ImageData(76, 76), ...Object.fromEntries((["open", "closed", "unknown"] as const).flatMap((s) => [[s, icon(t, s, false)], ["sel-" + s, icon(t, s, true)]])) });
export const CLUSTER = { cluster: true, clusterRadius: 40, clusterMaxZoom: 9, clusterProperties: { open: ["+", ["get", "open"]] } };
export function schoolLayers(t: Tone): LayerSpecification[] {
  const group = ["has", "point_count"], dead = ["==", ["get", "open"], 0], label = { "text-variable-anchor": ["left", "right", "top", "bottom"] as ("left" | "right" | "top" | "bottom")[], "text-radial-offset": 1, "text-justify": "auto" as const, "text-size": 14, "text-max-width": 20, "icon-allow-overlap": true, "icon-image": x(["get", "icon"]) };
  return [
    { id: "clusters", type: "circle", source: "schools", filter: x(group) as never, paint: { "circle-color": x(["case", dead, t.paper, t.violet]), "circle-radius": x(["step", ["get", "point_count"], 16, 5, 19, 15, 24]), "circle-stroke-width": 2.5, "circle-stroke-color": x(["case", dead, t.gone, t.sun]) } },
    // High schools are named from the start. The others wait until there's room for them.
    { id: "marks", type: "symbol", source: "schools", filter: x(["!", group]) as never, layout: { ...label, "text-field": x(["step", ["zoom"], ["case", ["==", ["get", "high"], 1], ["get", "name"], ""], 5.5, ["get", "name"]]), "text-font": FONT, "text-optional": true, "symbol-sort-key": x(["get", "rank"]) }, paint: { "text-color": t.ink, "text-halo-color": t.land, "text-halo-width": 1.6 } },
    // Above the marks so that it's placed first. Its clear icon keeps names from running under the bubble.
    { id: "cluster-n", type: "symbol", source: "schools", filter: x(group) as never, layout: { "text-field": ["to-string", ["get", "point_count"]], "text-font": BOLD, "text-size": 15, "text-allow-overlap": true, "icon-image": "room", "icon-allow-overlap": true }, paint: { "text-color": x(["case", dead, t.gone, "#ffffff"]) } },
    { id: "chosen", type: "symbol", source: "chosen", layout: { ...label, "text-field": x(["get", "name"]), "text-font": BOLD, "text-size": 16, "text-radial-offset": 1.25, "text-allow-overlap": true }, paint: { "text-color": t.violetInk, "text-halo-color": t.land, "text-halo-width": 2.2 } },
  ];
}
type Show = "" | "open" | "closed";
const onMap = (b: Base, year: number, filter: Show) => { const s = statusIn(b, year); return s !== "before" && (!filter || s === filter); };
/** The communities standing in a given year. The chosen one is left out of the clusters, so it's never hidden inside a number. */
export function schoolPoints(year: number, filter: Show, chosen: string): { rest: Features; chosen: Features } {
  const make = (b: Base, big = ""): Feature => { const s = statusIn(b, year), lead = leadSchool(b), high = /high|unit/.test(lead.level) ? 1 : 0; return point([b.lon, b.lat], { id: b.id, name: lead.short, icon: big + s, open: s === "closed" ? 0 : 1, high, rank: (high ? 0 : 2) + (s === "open" ? 0 : 1) - b.schools.length / 20 }); };
  const all = bases.filter((b) => onMap(b, year, filter)), one = all.find((b) => b.id === chosen); return { rest: collect(all.filter((b) => b !== one).map((b) => make(b))), chosen: collect(one ? [make(one, "sel-")] : []) };
}
const ran = (b: Base) => { const l = life[b.id]; return l ? `${l.from} to ${l.to ?? "now"}` : b.closed ? "Defunct" : "Active"; };

/** Every community with a school. Drag the year to watch them open and close. `near` starts the map at the chosen school. */
export function SchoolMap({ sel, pick, show: filter, setShow, near }: { sel: string; pick: (id: string) => void; show: Show; setShow: (s: Show) => void; near?: boolean }) {
  const { api } = useApp(), [year, setYear] = useState(THIS_YEAR), [kit, setKit] = useState<Kit | null>(null), [pop, setPop] = useState(""), was = useRef(sel), b = baseById(pop), chosen = baseById(sel);
  const count = (s: Status) => bases.filter((b) => statusIn(b, year) === s).length, data = useMemo(() => schoolPoints(year, filter, sel), [year, filter, sel]);
  useEffect(() => { if (kit) { show(kit, "schools", data.rest); show(kit, "chosen", data.chosen); } }, [kit, data]);
  useEffect(() => { if (b && !onMap(b, year, filter)) setPop(""); }, [b, year, filter]);
  // Chosen somewhere else on the page: go there. Chosen on the map: it's already in view.
  useEffect(() => { if (!kit || !chosen || was.current === sel) return; was.current = sel; setPop(""); kit.fly({ center: [chosen.lon, chosen.lat], zoom: Math.max(kit.map.getZoom(), 6) }); }, [kit, sel, chosen]);
  useEffect(() => {
    if (!kit) return; const { map: m } = kit, layers = ["chosen", "marks", "clusters"], el = document.createElement("div"), pin = new kit.gl.Marker({ element: el }); el.className = "lift"; el.setAttribute("aria-hidden", "true"); let on = "";
    const spot = (f: MapGeoJSONFeature) => (f.geometry as unknown as { coordinates: Spot }).coordinates, leaves = (f: MapGeoJSONFeature, n = 100) => (m.getSource("schools") as GeoJSONSource).getClusterLeaves(f.properties.cluster_id, n, 0);
    const clear = () => { on = ""; pin.remove(); kit.tip(null); m.getCanvas().style.cursor = ""; };
    const move = (e: MapMouseEvent) => {
      if (kit.touch) return; const f = under(kit, e, layers), key = f ? String(f.properties.id ?? "c" + f.properties.cluster_id) : ""; if (key === on) return; clear(); if (!f) return; on = key; m.getCanvas().style.cursor = "pointer"; const at = spot(f);
      if (f.properties.cluster_id === undefined) { const b = baseById(f.properties.id)!; if (f.layer.id === "marks") { el.className = "lift " + f.properties.icon; pin.setLngLat([b.lon, b.lat]).addTo(m); } kit.tip([b.lon, b.lat], leadSchool(b).short, `${areaOf(b)}. ${ran(b)}`, 18); return; }
      leaves(f).then((l) => { if (on !== key) return; const n = l.map((q) => q.properties!).sort((a, b) => a.rank - b.rank).map((q) => q.name); kit.tip(at, n.slice(0, 3).join(", "), n.length > 3 ? `and ${n.length - 3} more. Click to open them up` : "Click to open them up", 28); }).catch(() => {});
    };
    const tap = async (e: MapMouseEvent) => {
      const f = under(kit, e, layers); clear(); if (!f) return setPop(""); if (f.properties.cluster_id === undefined) return setPop(f.properties.id);
      setPop(""); try {
        const [z, l] = await Promise.all([(m.getSource("schools") as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id), leaves(f)]), box = new kit.gl.LngLatBounds(); for (const q of l) box.extend((q.geometry as unknown as { coordinates: Spot }).coordinates);
        m.easeTo({ center: box.getCenter(), zoom: Math.min(10.2, Math.max(z + .1, m.getZoom() + 1.5, Math.min(9, m.cameraForBounds(box, { padding: 70 })?.zoom ?? 0))), duration: 650 });
      } catch { /* the year moved and the cluster is gone */ }
    };
    m.on("mousemove", move); m.on("mouseout", clear); m.on("movestart", clear); m.on("click", tap); return () => { clear(); m.off("mousemove", move); m.off("mouseout", clear); m.off("movestart", clear); m.off("click", tap); };
  }, [kit]);
  return <div>
    <div className="row" style={{ marginBottom: 14 }} role="group" aria-label="Show">{(["open", "closed"] as const).map((s) => <button key={s} className="key" aria-pressed={filter === s} onClick={() => setShow(filter === s ? "" : s)}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><Mark x={9} y={9} s={s} r={6.5} /></svg>{count(s)} {s === "open" ? "active" : "defunct"}</button>)}{year < THIS_YEAR && <span className="small"><svg width="14" height="14" viewBox="0 0 14 14" style={{ display: "inline" }} aria-hidden="true"><circle cx="7" cy="7" r="3.500" className="un" /></svg> {count("unknown")} with no dates found yet</span>}</div>
    <WorldMap label={`World map of schools in ${year}. The same schools are listed further down.`} layers={schoolLayers} icons={schoolIcons} ready={setKit} tiles={!api.demo}
      start={() => (near && chosen ? { center: [chosen.lon, chosen.lat], zoom: 5 } : opening(chosen?.region ?? "pacific")())} sources={{ schools: { type: "geojson", data: data.rest as never, ...CLUSTER } as never, chosen: { type: "geojson", data: data.chosen as never } }}>
      {kit && b && <Pop kit={kit} at={[b.lon, b.lat]} gap={20} onClose={() => setPop("")}><b>{leadSchool(b).short}</b><p>{areaOf(b)}</p><p className="small">{ran(b)}</p>{b.id !== sel && <button className="btn main tiny" onClick={() => { was.current = b.id; setPop(""); pick(b.id); }}>Open</button>}</Pop>}</WorldMap>
    <div className="years"><output htmlFor="yr">{year === THIS_YEAR ? "Today" : year}</output><div><div className="hist" aria-hidden="true">{openIn.map((n, i) => <i key={i} className={YEARS[i] <= year ? "in" : ""} style={{ height: (n / peak) * 100 + "%" }} />)}</div>
      <input id="yr" type="range" min={1946} max={THIS_YEAR} value={year} onChange={(e) => setYear(+e.target.value)} aria-label="Year" aria-valuetext={`${year}, ${openIn[year - 1946]} of ${dated.length} dated high schools open`} /><div className="ends"><span>1946</span><span>{year === THIS_YEAR ? `${dated.length} high schools with known dates` : `${openIn[year - 1946]} of ${dated.length} dated high schools open`}</span><span>Today</span></div></div></div>
    <style>{`.key{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px 0 12px;border:1px solid var(--line);border-radius:3px;background:none;color:var(--ink);font:600 15.5px var(--sans);cursor:pointer}.key:hover{border-color:var(--violet-ink)}.key[aria-pressed=true]{background:var(--wash);border-color:var(--violet-ink)}
.years{display:grid;grid-template-columns:150px minmax(0,1fr);gap:24px;align-items:end;margin-top:20px}.years output{font:700 44px/1 var(--slab);padding-bottom:26px}.hist{display:flex;align-items:end;gap:1px;height:46px;padding:0 9px}.hist i{flex:1;background:var(--line)}.hist i.in{background:var(--violet-ink)}
.years input{display:block;width:100%;min-height:28px!important;padding:0!important;border:0!important;background:none!important;accent-color:var(--violet-ink);cursor:ew-resize}.ends{display:flex;justify-content:space-between;font-size:14px;color:var(--soft)}
.lift{width:18px;height:18px;pointer-events:none}.lift:before{content:"";position:absolute;inset:0;border-radius:50%;background:var(--sun);border:2px solid var(--on-sun);animation:lift .16s ease-out forwards}.lift.closed:before{border-radius:0;border:0;background:var(--gone);clip-path:polygon(12% 0,50% 38%,88% 0,100% 12%,62% 50%,100% 88%,88% 100%,50% 62%,12% 100%,0 88%,38% 50%,0 12%)}.lift.unknown:before{inset:4px;border:0;background:var(--gone)}@keyframes lift{to{transform:scale(1.55)}}
@media(max-width:700px){.years{grid-template-columns:minmax(0,1fr);gap:8px}.years output{padding:0;font-size:34px}}`}</style></div>;
}
