"use client";
// The one map behind the site. MapLibre and the outlines arrive only when a map is about to be seen, and nothing here re-renders while you move.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ExpressionSpecification, FilterSpecification, GeoJSONSourceSpecification, LayerSpecification, LngLatBoundsLike, Map as GL, StyleSpecification } from "maplibre-gl";
import { regionName, type Region } from "@/data/bases";

export type Spot = [number, number];
export type Feature = { type: "Feature"; id?: string | number; properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } };
export type Features = { type: "FeatureCollection"; features: Feature[] };
export const collect = (features: Feature[]): Features => ({ type: "FeatureCollection", features });
export const point = (at: Spot, properties: Record<string, unknown>, id?: string | number): Feature => ({ type: "Feature", id, properties, geometry: { type: "Point", coordinates: at } });

/** West, south, east, north. Everything in a region is inside its box, and the region buttons frame it. */
export const regionBox: Record<Region, [number, number, number, number]> = { americas: [-126, 5, -62, 50], europe: [-29, 25, 53, 66], pacific: [117, 11, 154, 44] };
export const NEAR_Z = 10.5, TILE_Z = 16;

type Packed = { q: number; arcs: number[][]; coast: number[]; border: number[]; land: { a: number[][][] }[]; areas: { k: string; n: string; a: number[][][] }[]; names: [string, number, number, number][] };
/** Undoes scripts/build-map.mjs: whole-number steps along shared arcs become GeoJSON. */
export function unpackWorld(w: Packed) {
  const arcs = w.arcs.map((a) => { const out: Spot[] = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) out.push([(x += a[i]) / w.q, (y += a[i + 1]) / w.q]); return out; });
  const ring = (r: number[]) => { let end = 0; return r.flatMap((i, n) => { let a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; const add = n ? Math.round((end - a[0][0]) / 360) * 360 : 0; if (add) a = a.map(([x, y]) => [x + add, y]); end = a[a.length - 1][0]; return n ? a.slice(1) : a; }); };
  const shape = (s: { a: number[][][] }, p: Record<string, unknown> = {}): Feature => ({ type: "Feature", properties: p, geometry: { type: "MultiPolygon", coordinates: s.a.map((q) => q.map(ring).filter((r) => r.length > 3)).filter((q) => q.length) } });
  const lines = (l: number[], kind: string): Feature => ({ type: "Feature", properties: { kind }, geometry: { type: "MultiLineString", coordinates: l.map((i) => arcs[i]) } });
  return { land: collect(w.land.map((s) => shape(s))), areas: collect(w.areas.map((s) => shape(s, { k: s.k, name: s.n }))), lines: collect([lines(w.coast, "coast"), lines(w.border, "border")]), names: collect(w.names.map(([name, x, y, z]) => point([x, y], { name, z }))) };
}

const TONES = { sea: "--sea", land: "--ground", edge: "--edge", ink: "--ink", soft: "--soft", paper: "--paper", violet: "--violet", violetInk: "--violet-ink", sun: "--sun", onSun: "--on-sun", road: "--road", base: "--base", gone: "--gone", h1: "--h1", h2: "--h2", h3: "--h3", h4: "--h4", h5: "--h5" } as const;
export type Tone = Record<keyof typeof TONES, string>;
/** The page's own colours, resolved for the theme showing now. */
function readTone(el: HTMLElement): Tone {
  const probe = el.appendChild(document.createElement("i")), out = {} as Tone; probe.hidden = true;
  for (const [k, v] of Object.entries(TONES)) { probe.style.color = `var(${v})`; out[k as keyof Tone] = getComputedStyle(probe).color; }
  probe.remove(); return out;
}
/** With no glyph server set, MapLibre draws letters from the page's own fonts. The first name only sets the weight. */
export const FONT = ["Public Sans SemiBold", "Public Sans"], BOLD = ["Public Sans Bold", "Public Sans"];
const zoomed = (...stops: number[]): ExpressionSpecification => ["interpolate", ["linear"], ["zoom"], ...stops] as unknown as ExpressionSpecification;
export function baseLayers(t: Tone): LayerSpecification[] {
  return [
    { id: "sea", type: "background", paint: { "background-color": t.sea } },
    { id: "land", type: "fill", source: "land", paint: { "fill-color": t.land, "fill-antialias": false } },
    { id: "areas", type: "fill", source: "areas", paint: { "fill-color": t.land, "fill-antialias": false } },
    { id: "border", type: "line", source: "lines", filter: ["==", ["get", "kind"], "border"], paint: { "line-color": t.edge, "line-width": zoomed(1, .5, 6, 1.2) } },
    { id: "coast", type: "line", source: "lines", filter: ["==", ["get", "kind"], "coast"], paint: { "line-color": t.edge, "line-width": zoomed(1, .7, 6, 1.4) } },
    { id: "names", type: "symbol", source: "names", filter: ["<=", ["get", "z"], ["zoom"]], layout: { "text-field": ["get", "name"], "text-font": FONT, "text-size": zoomed(1, 11, 5, 14), "text-max-width": 7, "text-padding": 6, "symbol-sort-key": ["get", "z"] }, paint: { "text-color": t.soft, "text-halo-color": t.land, "text-halo-width": 1.2, "text-opacity": .85 } },
  ];
}
/** Real streets, towns and the base itself, from OpenFreeMap's OpenMapTiles data. Only on the live site, and the map is whole without them. */
export function tileLayers(t: Tone): LayerSpecification[] {
  const src = { source: "omt" }, cls = (...c: string[]): FilterSpecification => ["match", ["get", "class"], c, true, false] as unknown as FilterSpecification;
  const road = (id: string, minzoom: number, c: string[], w: number[]): LayerSpecification => ({ id, type: "line", ...src, "source-layer": "transportation", minzoom, filter: cls(...c), layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": t.road, "line-width": zoomed(...w) } });
  return [
    { id: "t-base", type: "fill", ...src, "source-layer": "landuse", minzoom: 7, filter: cls("military"), paint: { "fill-color": t.base } },
    { id: "t-water", type: "fill", ...src, "source-layer": "water", minzoom: 5, paint: { "fill-color": t.sea } },
    { id: "t-stream", type: "line", ...src, "source-layer": "waterway", minzoom: 9, paint: { "line-color": t.sea, "line-width": zoomed(9, .6, 15, 3) } },
    { id: "t-runway", type: "line", ...src, "source-layer": "aeroway", minzoom: 10, filter: cls("runway", "taxiway"), paint: { "line-color": t.edge, "line-width": zoomed(10, 1, 15, 14) } },
    { id: "t-building", type: "fill", ...src, "source-layer": "building", minzoom: 13, paint: { "fill-color": t.edge, "fill-opacity": .6 } },
    road("t-lane", 13, ["minor", "service", "track", "path"], [13, .6, 16, 5]), road("t-street", 9, ["secondary", "tertiary"], [9, .5, 16, 9]), road("t-main", 6, ["motorway", "trunk", "primary"], [6, .6, 16, 13]),
    { id: "t-rail", type: "line", ...src, "source-layer": "transportation", minzoom: 10, filter: cls("rail"), paint: { "line-color": t.edge, "line-width": 1.2, "line-dasharray": [3, 2] } },
    { id: "t-place", type: "symbol", ...src, "source-layer": "place", minzoom: 5, filter: cls("city", "town", "village", "suburb"), layout: { "text-field": ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]], "text-font": FONT, "text-size": zoomed(5, 11, 14, 15), "text-max-width": 8, "text-padding": 10, "symbol-sort-key": ["coalesce", ["get", "rank"], 99] }, paint: { "text-color": t.soft, "text-halo-color": t.land, "text-halo-width": 1.4 } },
  ];
}
export const emptyStyle = (t: Tone, w: ReturnType<typeof unpackWorld>): StyleSpecification => ({ version: 8, sources: Object.fromEntries(Object.entries(w).map(([k, data]) => [k, { type: "geojson", data, tolerance: .3, ...(k === "areas" ? { promoteId: "k" } : {}) } as GeoJSONSourceSpecification])), layers: baseLayers(t) });

/** What a screen gets once its map is up. */
export type Kit = { map: GL; gl: typeof import("maplibre-gl"); fly: (to: { center: Spot; zoom: number } | { box: LngLatBoundsLike; max?: number }) => void; tip: (at: Spot | null, title?: string, sub?: string, gap?: number) => void; touch: boolean };
type Props = { label: string; start: () => LngLatBoundsLike | { center: Spot; zoom: number }; layers: (t: Tone) => LayerSpecification[]; sources: Record<string, GeoJSONSourceSpecification>; icons?: (t: Tone) => Record<string, ImageData>; ready: (k: Kit | null) => void; tiles?: boolean; children?: ReactNode };
const SRC = "https://tiles.openfreemap.org/planet";
export function WorldMap({ label, start, layers, sources, icons, ready, tiles, children }: Props) {
  const box = useRef<HTMLDivElement>(null), tag = useRef<HTMLDivElement>(null), kit = useRef<Kit | null>(null), [state, setState] = useState<"" | "on" | "none">(""), [credit, setCredit] = useState(false);
  useEffect(() => {
    const el = box.current!; let map: GL | undefined, gone = false, undo = () => {};
    const open = async () => {
      const [lib, file] = await Promise.all([import("maplibre-gl"), import("@/data/world.json"), Promise.race([Promise.all(["600", "700"].map((w) => document.fonts.load(w + ' 14px "Public Sans"'))), new Promise((r) => setTimeout(r, 1500))]).catch(() => {})]); if (gone) return;
      const gl = (lib as unknown as { default?: typeof lib }).default ?? lib, world = unpackWorld((file as unknown as { default?: Packed }).default ?? (file as unknown as Packed)); let tone = readTone(el), live = false; const at = start();
      try {
        map = new gl.Map({ container: el, style: emptyStyle(tone, world), ...("center" in (at as object) ? (at as { center: Spot; zoom: number }) : { bounds: at as LngLatBoundsLike, fitBoundsOptions: { padding: 20 } }),
          minZoom: .4, maxZoom: NEAR_Z, maxPitch: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false, cooperativeGestures: true, attributionControl: false, fadeDuration: 100, pixelRatio: Math.min(devicePixelRatio, 2),
          locale: { "Map.Title": label, "CooperativeGesturesHandler.WindowsHelpText": "Hold Ctrl and scroll to zoom", "CooperativeGesturesHandler.MacHelpText": "Hold ⌘ and scroll to zoom", "CooperativeGesturesHandler.MobileHelpText": "Move the map with two fingers" } });
      } catch { el.replaceChildren(); setState("none"); return; }
      const m = map; m.touchZoomRotate.disableRotation(); m.keyboard.disableRotation();
      const paint = () => { const im = icons?.(tone) ?? {}; for (const [k, d] of Object.entries(im)) { if (m.hasImage(k)) m.updateImage(k, d); else m.addImage(k, d, { pixelRatio: 2 }); } };
      // Our outlines stand in for the coast until real water has arrived. Past zoom 9 the real one takes over.
      const surface = (on: boolean) => { live = on; m.setPaintProperty("sea", "background-color", on ? ["step", ["zoom"], tone.sea, 9, tone.land] : tone.sea); m.setLayerZoomRange("coast", 0, on ? 9 : 24); m.setLayerZoomRange("names", 0, on ? 7 : 24); m.setMaxZoom(on ? TILE_Z : NEAR_Z); setCredit(on); };
      const own = () => [...baseLayers(tone), ...layers(tone), ...(m.getSource("omt") ? tileLayers(tone) : [])];
      const theme = () => { if (!m.getLayer("sea")) return; tone = readTone(el); paint(); for (const l of own()) for (const [k, v] of Object.entries(l.paint ?? {})) m.setPaintProperty(l.id, k, v); surface(live); };
      m.on("load", () => {
        paint(); for (const [k, s] of Object.entries(sources)) m.addSource(k, s); for (const l of layers(tone)) m.addLayer(l, l.id.startsWith("under-") ? "border" : undefined);
        const url = tiles ? process.env.NEXT_PUBLIC_MAP_TILES ?? SRC : "";
        if (url) { m.addSource("omt", { type: "vector", url }); for (const l of tileLayers(tone)) m.addLayer(l, l.type === "symbol" ? "names" : "border"); m.on("sourcedata", (e) => { if (!live && e.sourceId === "omt" && e.tile && (e.tile as { state?: string }).state === "loaded") surface(true); }); }
        const coarse = matchMedia("(hover:none)").matches; let shown: Spot | null = null, gap = 0;
        const place = () => { const t = tag.current; if (!t || !shown) return; const p = m.project(shown), w = m.getContainer().clientWidth, half = t.offsetWidth / 2 + 8, up = p.y > t.offsetHeight + gap + 8; t.style.transform = `translate(${Math.round(Math.max(half, Math.min(w - half, p.x)) - half + 8)}px,${Math.round(up ? p.y - t.offsetHeight - gap : p.y + gap)}px)`; };
        m.on("move", place);
        kit.current = { map: m, gl, touch: coarse, fly: (to) => { if ("center" in to) m.flyTo({ ...to, speed: 1.6, maxDuration: 2200 }); else m.fitBounds(to.box, { padding: 28, maxZoom: to.max ?? 9, speed: 1.6, maxDuration: 2200 }); },
          tip: (at, title = "", sub = "", g = 14) => { const t = tag.current; if (!t) return; shown = at; gap = g; t.hidden = !at; if (!at) return; t.firstElementChild!.textContent = title; t.lastElementChild!.textContent = sub; place(); } };
        setState("on"); ready(kit.current);
      });
      // A tile that can't be fetched must never cost the map: go back to our own outlines and carry on.
      m.on("error", (e) => { if ((e as unknown as { sourceId?: string }).sourceId === "omt" || m.getSource("omt")) { if (live) surface(false); } else console.error(e.error); });
      const dark = matchMedia("(prefers-color-scheme:dark)"), seen = new MutationObserver(theme); dark.addEventListener("change", theme); seen.observe(document.documentElement, { attributeFilter: ["data-theme"] }); undo = () => { dark.removeEventListener("change", theme); seen.disconnect(); };
    };
    const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) { eye.disconnect(); open().catch(() => !gone && setState("none")); } }, { rootMargin: "400px" }); eye.observe(el);
    return () => { gone = true; eye.disconnect(); undo(); if (kit.current) { kit.current = null; ready(null); } map?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const go = (r: Region) => { const [w, s, e, n] = regionBox[r]; kit.current?.fly({ box: [[w, s], [e, n]] }); }, off = state !== "on";
  return <div className={"wm " + state}>
    <div ref={box} className="wm-map" />
    {state === "none" ? <p className="wm-no">Your browser can’t draw this map. Everything on it is listed below.</p> : <>
      <div className="wm-go" role="group" aria-label="Go to a region">{(Object.keys(regionBox) as Region[]).map((r) => <button key={r} disabled={off} onClick={() => go(r)}>{regionName[r]}</button>)}</div>
      <div className="wm-z"><button aria-label="Zoom in" disabled={off} onClick={() => kit.current?.map.zoomIn()}>+</button><button aria-label="Zoom out" disabled={off} onClick={() => kit.current?.map.zoomOut()}>−</button></div>
      <div ref={tag} className="wm-tip" aria-hidden="true" hidden><b /><span /></div>
      {credit && <p className="wm-by"><a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p>}</>}
    {children}<style>{style}</style></div>;
}
/** A popup that stays until closed. Its content is ordinary React, so links and buttons behave as they do elsewhere. */
export function Pop({ kit, at, gap = 14, onClose, children }: { kit: Kit; at: Spot; gap?: number; onClose: () => void; children: ReactNode }) {
  const [el] = useState(() => document.createElement("div")), [x, y] = at, shut = useRef(onClose); shut.current = onClose;
  useEffect(() => {
    const p = new kit.gl.Popup({ offset: gap, maxWidth: "280px", focusAfterOpen: false, closeOnClick: false }).setLngLat([x, y]).setDOMContent(el).addTo(kit.map); let ours = false; p.on("close", () => !ours && shut.current());
    const esc = (e: KeyboardEvent) => e.key === "Escape" && shut.current(); addEventListener("keydown", esc); return () => { ours = true; removeEventListener("keydown", esc); p.remove(); };
  }, [kit, x, y, gap, el]);
  return createPortal(children, el);
}
const style = `.wm{--sea:light-dark(#e9e2f5,#130c1c);--ground:light-dark(#fff,#291e3a);--edge:light-dark(#c9bbdf,#4a3a63);--road:light-dark(#d9cdea,#46365f);--base:light-dark(#fff0b8,#4b3d1c);--gone:light-dark(#6b5f7c,#b9adc9);--h1:light-dark(#e3d8f4,#3f2b61);--h2:light-dark(#bfa9e4,#5d4190);--h3:light-dark(#9674cd,#7f5dbd);--h4:light-dark(#6a42a9,#a886e2);--h5:light-dark(#3b1a70,#d9c6fa);
position:relative;height:560px;background:var(--sea);overflow:hidden;border-radius:4px}.wm-map{position:absolute!important;inset:0;opacity:0;transition:opacity .3s}.wm.on .wm-map{opacity:1}.wm-no{position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:24px;max-width:none;text-align:center;color:var(--soft)}
.wm-go,.wm-z{position:absolute;z-index:2;display:flex;background:var(--paper);border:1px solid var(--edge);border-radius:4px;overflow:hidden}.wm-go{left:12px;top:12px}.wm-z{right:12px;top:12px;flex-direction:column}.wm-go button,.wm-z button{min-height:44px;padding:0 15px;border:0;background:none;color:var(--violet-ink);font:600 15px var(--sans);cursor:pointer}.wm-z button{width:44px;padding:0;font-size:23px;line-height:1}.wm-go button+button{border-left:1px solid var(--edge)}.wm-z button+button{border-top:1px solid var(--edge)}.wm-go button:hover:not(:disabled),.wm-z button:hover:not(:disabled){background:var(--wash)}.wm-go button:disabled,.wm-z button:disabled{color:var(--soft);cursor:default}.wm-go :focus-visible,.wm-z :focus-visible{outline-offset:-3px;box-shadow:none}
.wm-tip{position:absolute;left:0;top:0;z-index:3;pointer-events:none;max-width:min(280px,80%);background:var(--ink);color:var(--paper);padding:7px 12px;border-radius:3px;font-size:14.5px;line-height:1.35}.wm-tip b,.wm-tip span{display:block}
.wm-by{position:absolute;right:0;bottom:0;z-index:2;margin:0;padding:2px 8px;background:var(--paper);color:var(--soft);font-size:12px;max-width:none}.wm-by a{color:inherit}
.wm .maplibregl-map{font:15px/1.45 var(--sans)}.wm .maplibregl-canvas:focus-visible{outline:3px solid var(--sun);outline-offset:-3px;box-shadow:none}.wm .maplibregl-popup{z-index:4}.wm .maplibregl-popup-content{padding:14px 16px;background:var(--paper);color:var(--ink);border:1px solid var(--edge);border-radius:4px;box-shadow:0 6px 20px #1d132b26}.wm .maplibregl-popup-tip{display:none}.wm .maplibregl-popup-close-button{width:40px;height:40px;font:400 22px/1 var(--sans);color:var(--soft)}.wm .maplibregl-popup-close-button:hover{background:none;color:var(--ink)}.wm .maplibregl-popup-content b{display:block;padding-right:26px;font:700 18px/1.25 var(--slab)}.wm .maplibregl-popup-content p{margin:3px 0 0}.wm .maplibregl-popup-content .btn{margin-top:11px;width:100%}
.wm .maplibregl-cooperative-gesture-screen{inset:auto 0 18px;padding:0;background:none;font:600 15px var(--sans);transition:opacity .4s ease .9s}.wm .maplibregl-cooperative-gesture-screen.maplibregl-show{transition:opacity .05s}.wm .maplibregl-cooperative-gesture-screen>div{padding:9px 16px;border-radius:4px;background:var(--ink);color:var(--paper)}
@media(max-width:900px){.wm{height:62vh;height:62svh;min-height:380px}}@media(max-width:400px){.wm-go button{padding:0 11px}}`;
