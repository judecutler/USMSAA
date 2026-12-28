"use client";
import { useState } from "react";
import map from "@/data/map.json";
import { baseById, bases, regionName, type Region } from "@/data/bases";
import { Link } from "@/lib/nav";
import { useApp, useLoad } from "@/lib/store";

type Panel = { w: number; h: number; land: string; lines?: string; inset?: string; insetBox?: number[] };
const panels = map.panels as Record<Region, Panel>, points = map.points as unknown as Record<string, [number, number] | null>;
const areas = map.areas as Record<string, { region: string; name: string; x: number; y: number }>;
const order: Region[] = ["americas", "europe", "pacific"], focus: Record<Region, [number, number]> = { americas: [470, 230], europe: [245, 215], pacific: [130, 150] };
export const areaName = (k: string | null) => (k ? areas[k]?.name ?? k : "");
export const areaList = Object.entries(areas).map(([k, a]) => [k, a.name] as const).sort((a, b) => a[1].localeCompare(b[1]));

export function RegionMap() {
  const { api } = useApp(), [counts] = useLoad((a) => a.areas(), {} as Record<string, number>);
  const [layer, setLayer] = useState<"live" | "schools">("live"), [sel, setSel] = useState<{ t: "base" | "area"; id: string }>({ t: "area", id: "VA" }), [zoom, setZoom] = useState<Record<string, number>>({});
  const max = Math.max(1, ...Object.values(counts)), base = sel.t === "base" ? baseById(sel.id) : null, top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const pick = (id: string) => setSel({ t: "base", id });
  return <div className="map">
    <div className="row" role="group" aria-label="What to show">
      <button className={"btn tiny" + (layer === "live" ? " main" : "")} aria-pressed={layer === "live"} onClick={() => { setLayer("live"); setSel({ t: "area", id: top[0]?.[0] ?? "VA" }); }}>Where alumni live now</button>
      <button className={"btn tiny" + (layer === "schools" ? " main" : "")} aria-pressed={layer === "schools"} onClick={() => { setLayer("schools"); pick("sasebo"); }}>Where the schools are</button>
    </div>
    <div className="panels">{order.map((r) => {
      const p = panels[r], z = zoom[r] ?? 1, at = base?.region === r ? points[base.id] : null, [cx, cy] = at ?? focus[r], w = p.w / z, h = p.h / z;
      const x = Math.max(0, Math.min(p.w - w, cx - w / 2)), y = Math.max(0, Math.min(p.h - h, cy - h / 2));
      return <figure key={r} style={{ flex: p.w }}><figcaption><strong>{regionName[r]}</strong><button className="zoom" onClick={() => setZoom({ ...zoom, [r]: z > 5 ? 1 : z * 2.4 })}>{z > 5 ? "Zoom out" : "Zoom in"}</button></figcaption>
        <svg viewBox={`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`} role="group" aria-label={"Map of " + regionName[r]}>
          <path d={p.land} className="land" />{p.lines && <path d={p.lines} className="lines" vectorEffect="non-scaling-stroke" />}
          {p.inset && p.insetBox && <g><rect x={p.insetBox[0]} y={p.insetBox[1]} width={p.insetBox[2]} height={p.insetBox[3]} className="box" /><path d={p.inset} className="land" /></g>}
          {layer === "live" && Object.entries(counts).filter(([k]) => areas[k]?.region === r).sort((a, b) => b[1] - a[1]).map(([k, n]) => <circle key={k} cx={areas[k].x} cy={areas[k].y} r={(4 + 22 * Math.sqrt(n / max)) / Math.sqrt(z)} className={"live" + (sel.id === k ? " on" : "")} tabIndex={0} role="button" aria-label={`${areas[k].name}, ${n} members`} onClick={() => setSel({ t: "area", id: k })} onFocus={() => setSel({ t: "area", id: k })} onPointerEnter={() => setSel({ t: "area", id: k })} />)}
          {bases.filter((b) => b.region === r && points[b.id]).sort((a, b) => +(a.id === sel.id) - +(b.id === sel.id)).map((b) => { const [px, py] = points[b.id]!, big = layer === "schools"; return <circle key={b.id} cx={px} cy={py} r={(big ? (b.id === sel.id ? 8 : 5) : 2) / Math.sqrt(z) / (z > 5 ? 1.3 : 1)} className={"dot" + (b.closed ? " closed" : "") + (b.id === sel.id ? " on" : "")} {...(big ? { tabIndex: 0, role: "button", "aria-label": b.name + (b.closed ? ", closed" : ""), onClick: () => pick(b.id), onFocus: () => pick(b.id) } : { pointerEvents: "none" as const })} />; })}
        </svg></figure>; })}</div>
    <div className="readout" aria-live="polite">
      {base ? <><div><h3>{base.name}</h3><p>{base.place}{base.closed ? ". The school here has closed." : ""}</p></div><p>{base.schools.join(", ")}</p><Link className="btn tiny" href={"/history/" + base.id}>Open {base.name.replace(/ \(.*/, "")}</Link></>
        : <><div><h3>{areaName(sel.id)}</h3><p>{counts[sel.id] ? `${counts[sel.id]} members live here` : "Not enough members yet to show a number"}</p></div>
          <ol className="bars">{top.map(([k, n]) => <li key={k}><span>{areaName(k)}</span><i style={{ width: (n / max) * 55 + "%" }} /><b>{n}</b></li>)}</ol></>}
    </div>
    {layer === "schools" ? <p className="small">Off the edge of these maps: {bases.filter((b) => !points[b.id]).map((b, i) => <span key={b.id}>{i ? ", " : ""}<button className="link" onClick={() => pick(b.id)}>{b.name}</button></span>)}. Hollow dots are closed high schools.</p>
      : <p className="small">{api.demo ? "These counts are invented for the preview. " : ""}Counts come from members who share their state or country. An area with fewer than five people is never shown.</p>}
  </div>;
}
