"use client";
import { useMemo, useState, type PointerEvent } from "react";
import map from "@/data/map.json";
import { bases, life, regionName, shortName, statusIn, THIS_YEAR, type Base, type Region, type Status } from "@/data/bases";
import { useApp, useLoad } from "@/lib/store";

type Panel = { w: number; h: number; land: string; shapes: Record<string, string>; inset?: string; insetBox?: number[] };
const panels = map.panels as unknown as Record<Region, Panel>, points = map.points as unknown as Record<string, [number, number] | null>;
const areas = map.areas as Record<string, { region: string; name: string; x: number; y: number }>;
export const order: Region[] = ["americas", "europe", "pacific"];
export const areaName = (k: string | null) => (k ? k === "ZZ" ? "another country" : areas[k]?.name ?? k : "");
export const areaList = [...Object.entries(areas).map(([k, a]) => [k, a.name] as const).sort((a, b) => a[1].localeCompare(b[1])), ["ZZ", "Somewhere else"] as const];
const Base0 = ({ p }: { p: Panel }) => <>{p.land && <path d={p.land} className="land" />}{p.inset && p.insetBox && <g><rect x={p.insetBox[0]} y={p.insetBox[1]} width={p.insetBox[2]} height={p.insetBox[3]} className="box" /><path d={p.inset} className="land" /></g>}</>;

/** Darker means more members. Steps follow the square root, so small places still show a difference. */
export const step = (n: number, max: number) => (n ? Math.max(1, Math.ceil(5 * Math.sqrt(n / max))) : 0);
export function HeatMap() {
  const { api, me } = useApp(), [counts] = useLoad((a) => a.areas(), {} as Record<string, number>), max = Math.max(5, ...Object.values(counts));
  const [on, setOn] = useState<{ k: string; x: number; y: number } | null>(null), [lit, setLit] = useState(0);
  const list = Object.entries(counts).sort((a, b) => b[1] - a[1]), low = (s: number) => Math.max(5, Math.floor(((s - 1) / 5) ** 2 * max) + 1);
  return <div><div className="maps">{order.map((r) => { const p = panels[r], here = on && areas[on.k]?.region === r; return <figure key={r} style={{ flex: p.w }} onPointerLeave={() => setOn(null)}><figcaption>{regionName[r]}</figcaption><div style={{ position: "relative" }}>
    <svg viewBox={`0 0 ${p.w} ${p.h}`} role="img" aria-label={`${regionName[r]}, shaded by how many members live in each place. The full list is under the map.`}><Base0 p={p} />
      {Object.entries(p.shapes).sort((a, b) => +(a[0] === on?.k) - +(b[0] === on?.k)).map(([k, d]) => { const s = step(counts[k] ?? 0, max); return <path key={k} d={d} className={`shape h${s}${lit && lit !== s ? " dim" : ""}${on?.k === k ? " on" : ""}`} onPointerEnter={(e) => setOn({ k, ...at(e) })} onPointerMove={(e) => setOn({ k, ...at(e) })} />; })}
      {["GU", "OK-JP"].filter((k) => areas[k].region === r).map((k) => <circle key={k} cx={areas[k].x} cy={areas[k].y} r={k === "GU" ? 9 : 14} className={`shape h${step(counts[k] ?? 0, max)}${on?.k === k ? " on" : ""}`} onPointerEnter={(e) => setOn({ k, ...at(e) })} />)}
      {me?.area && areas[me.area]?.region === r && <text x={areas[me.area].x} y={areas[me.area].y + 5} textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--on-sun)" stroke="var(--sun)" strokeWidth="5" paintOrder="stroke" pointerEvents="none">You</text>}</svg>
    {here && <div className="tip" style={{ left: Math.min(88, Math.max(12, on.x)) + "%", top: Math.max(14, on.y) + "%" }}><b>{areas[on.k].name}</b>{counts[on.k] ? counts[on.k] + " members" : "Fewer than 5"}</div>}</div></figure>; })}</div>
    <div className="row" style={{ justifyContent: "space-between", margin: "16px 0 0", alignItems: "start" }}>
      <div className="scale" onPointerLeave={() => setLit(0)}>{[1, 2, 3, 4, 5].map((s) => <button key={s} onPointerEnter={() => setLit(s)} onFocus={() => setLit(s)} onBlur={() => setLit(0)} aria-label={`${low(s)} or more members`}><i className={"h" + s} />{low(s)}+</button>)}</div>
      <details className="plain"><summary>All {list.length} places</summary><ol>{list.map(([k, n]) => <li key={k}><span>{areaName(k)}</span><i style={{ width: `${(n / max) * 100}%` }} /><b>{n}</b></li>)}</ol></details></div>
    <p className="sample" style={{ margin: "12px 0 0" }}>{api.demo ? "Invented counts for the preview. " : ""}Members choose whether to be counted. A place needs five before it’s shaded.</p>
    <style>{`.plain{flex:0 1 420px}.plain ol{list-style:none;margin:0;padding:0;max-height:300px;overflow:auto;font-size:15px}.plain li{display:grid;grid-template-columns:130px minmax(0,1fr) 40px;gap:10px;align-items:center;padding:3px 0}.plain i{height:10px;background:var(--violet-ink)}.plain b{text-align:right}`}</style></div>;
}
const at = (e: PointerEvent<SVGElement>) => { const b = e.currentTarget.ownerSVGElement!.getBoundingClientRect(); return { x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100 }; };

const YEARS = Array.from({ length: THIS_YEAR - 1946 + 1 }, (_, i) => 1946 + i), dated = bases.filter((b) => life[b.id]);
const openIn = YEARS.map((y) => dated.filter((b) => { const l = life[b.id]; return y >= l.from && (!l.to || y < l.to); }).length), peak = Math.max(...openIn);
function Mark({ x, y, s, r }: { x: number; y: number; s: Status; r: number }) {
  if (s === "open") return <circle cx={x} cy={y} r={r} className="dot" />;
  if (s === "closed") return <path d={`M${x - r * .75} ${y - r * .75}L${x + r * .75} ${y + r * .75}M${x + r * .75} ${y - r * .75}L${x - r * .75} ${y + r * .75}`} className="x" />;
  return s === "unknown" ? <circle cx={x} cy={y} r={r * .45} className="un" /> : null;
}
/** Every community with a school. Drag the year to watch them open and close. */
export function SchoolMap({ sel, pick, show, setShow }: { sel: string; pick: (id: string) => void; show: "" | "open" | "closed"; setShow: (s: "" | "open" | "closed") => void }) {
  const [year, setYear] = useState(THIS_YEAR), [hot, setHot] = useState<Base | null>(null), [zoom, setZoom] = useState<Partial<Record<Region, [number, number]>>>({});
  const st = useMemo(() => Object.fromEntries(bases.map((b) => [b.id, statusIn(b, year)])), [year]), vis = (b: Base) => st[b.id] !== "before" && (!show || st[b.id] === show), count = (s: Status) => bases.filter((b) => st[b.id] === s).length;
  const Z = 3.4;
  return <div>
    <div className="row" style={{ marginBottom: 14 }} role="group" aria-label="Show">{(["open", "closed"] as const).map((s) => <button key={s} className="key" aria-pressed={show === s} onClick={() => setShow(show === s ? "" : s)}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><Mark x={9} y={9} s={s} r={6.5} /></svg>{count(s)} {s === "open" ? "active" : "defunct"}</button>)}{year < THIS_YEAR && <span className="small"><svg width="14" height="14" viewBox="0 0 14 14" style={{ display: "inline" }} aria-hidden="true"><circle cx="7" cy="7" r="3.500" className="un" /></svg> {count("unknown")} with no dates found yet</span>}</div>
    <div className="maps">{order.map((r) => {
      const p = panels[r], c = zoom[r], z = c ? Z : 1, w = p.w / z, h = p.h / z, x = c ? Math.max(0, Math.min(p.w - w, c[0] - w / 2)) : 0, y = c ? Math.max(0, Math.min(p.h - h, c[1] - h / 2)) : 0, k = c ? .42 : 1;
      const mine = bases.filter((b) => b.region === r && points[b.id] && vis(b)).sort((a, b) => +(a.id === sel) - +(b.id === sel) || +(st[a.id] === "open") - +(st[b.id] === "open"));
      const near = (e: PointerEvent<SVGSVGElement>) => { const b = e.currentTarget.getBoundingClientRect(), mx = x + ((e.clientX - b.left) / b.width) * w, my = y + ((e.clientY - b.top) / b.height) * h, px = w / b.width; const d = mine.map((m) => ({ m, d: Math.hypot(points[m.id]![0] - mx, points[m.id]![1] - my) / px })).sort((a, b) => a.d - b.d); return { d, mx, my }; };
      const tip = hot?.region === r && points[hot.id] ? hot : null;
      return <figure key={r} style={{ flex: p.w }}><figcaption>{regionName[r]}{c && <button className="maplink" onClick={() => setZoom({ ...zoom, [r]: undefined })}>Zoom out</button>}</figcaption><div style={{ position: "relative" }}>
        <svg viewBox={`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`} role="img" aria-label={`${regionName[r]} schools in ${year}. The same schools are listed further down.`} style={{ cursor: hot ? "pointer" : "default" }}
          onPointerMove={(e) => { const n = near(e).d[0]; setHot(n && n.d < 24 ? n.m : null); }} onPointerLeave={() => setHot(null)}
          onPointerUp={(e) => { const { d, mx, my } = near(e), n = d[0]; if (!n || n.d > 32) return; if (!c && d[2]?.d < 26) setZoom({ ...zoom, [r]: [mx, my] }); pick(n.m.id); }}>
          <Base0 p={p} />{Object.entries(p.shapes).map(([a, d]) => <path key={a} d={d} className="land" />)}
          {mine.map((b) => <Mark key={b.id} x={points[b.id]![0]} y={points[b.id]![1]} s={st[b.id]} r={6.5 * k} />)}
          {[sel, hot?.id].map((id, i) => id && mine.some((b) => b.id === id) && <circle key={i} cx={points[id]![0]} cy={points[id]![1]} r={11 * k} className="ring" />)}</svg>
        {tip && <div className="tip" style={{ left: Math.min(84, Math.max(16, ((points[tip.id]![0] - x) / w) * 100)) + "%", top: Math.max(12, ((points[tip.id]![1] - y) / h) * 100) + "%" }}><b>{shortName(tip)}</b>{life[tip.id] ? `${life[tip.id].from} to ${life[tip.id].to ?? "now"}` : tip.closed ? "Defunct" : "Active"}</div>}</div></figure>; })}</div>
    <div className="years"><output htmlFor="yr">{year === THIS_YEAR ? "Today" : year}</output><div><div className="hist" aria-hidden="true">{openIn.map((n, i) => <i key={i} className={YEARS[i] <= year ? "in" : ""} style={{ height: (n / peak) * 100 + "%" }} />)}</div>
      <input id="yr" type="range" min={1946} max={THIS_YEAR} value={year} onChange={(e) => setYear(+e.target.value)} aria-label="Year" aria-valuetext={`${year}, ${openIn[year - 1946]} of ${dated.length} dated high schools open`} /><div className="ends"><span>1946</span><span>{year === THIS_YEAR ? `${dated.length} high schools with known dates` : `${openIn[year - 1946]} of ${dated.length} dated high schools open`}</span><span>Today</span></div></div></div>
    <p className="small" style={{ margin: "10px 0 0" }}>Off these maps: {bases.filter((b) => !points[b.id] && vis(b)).map((b, i) => <span key={b.id}>{i ? ", " : ""}<button className="maplink" style={{ minHeight: 0, padding: 0 }} onClick={() => pick(b.id)}>{shortName(b)}</button>{st[b.id] === "closed" ? " (defunct)" : ""}</span>)}</p>
    <style>{`.key{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px 0 12px;border:1px solid var(--line);border-radius:3px;background:none;color:var(--ink);font:600 15.5px var(--sans);cursor:pointer}.key:hover{border-color:var(--violet-ink)}.key[aria-pressed=true]{background:var(--wash);border-color:var(--violet-ink)}
.years{display:grid;grid-template-columns:150px minmax(0,1fr);gap:24px;align-items:end;margin-top:20px}.years output{font:700 44px/1 var(--slab);padding-bottom:26px}.hist{display:flex;align-items:end;gap:1px;height:46px;padding:0 9px}.hist i{flex:1;background:var(--line)}.hist i.in{background:var(--violet-ink)}
.years input{display:block;width:100%;min-height:28px!important;padding:0!important;border:0!important;background:none!important;accent-color:var(--violet-ink);cursor:ew-resize}.ends{display:flex;justify-content:space-between;font-size:14px;color:var(--soft)}
@media(max-width:700px){.years{grid-template-columns:minmax(0,1fr);gap:8px}.years output{padding:0;font-size:34px}}`}</style></div>;
}
