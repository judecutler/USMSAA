"use client";
import { useEffect, useRef, useState } from "react";
import { Link } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { Face, classOf, day } from "@/components/ui";
import { SchoolMap, order } from "@/components/RegionMap";
import { baseById, bases, life, regionName, shortName, THIS_YEAR } from "@/data/bases";
import { famous, newsAbout, timeline, timelineSources } from "@/data/history";

const style = `.panel{border-top:4px solid var(--violet-ink);padding-top:24px}.panel h2{margin:0}.life{position:relative;height:30px;margin:22px 0 34px;border-bottom:2px solid var(--line)}.life i{position:absolute;bottom:-2px;height:14px;background:var(--sun);border:1.5px solid var(--on-sun)}.life i.off{background:var(--line);border-color:var(--soft)}.life span{position:absolute;bottom:-28px;font-size:14px;color:var(--soft)}.life b{position:absolute;bottom:16px;font-size:15px;white-space:nowrap}
.cols3{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr);gap:32px 44px}.cols3 h3{font-size:21px;margin:0 0 12px}.cols3 article{margin-bottom:20px}.cols3 h4{margin:0 0 4px;font:700 17px/1.3 var(--sans)}.cols3 p{margin:0 0 6px}.mini{display:flex;gap:12px;align-items:center;padding:9px 0;color:var(--ink);text-decoration:none}.mini .face{width:42px;height:42px;font-size:15px}.mini:hover b{text-decoration:underline}.mini small{display:block;font-size:14px;color:var(--soft)}
.regs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:40px}.regs button{display:flex;justify-content:space-between;gap:10px;width:100%;min-height:44px;align-items:center;padding:8px 0;border:0;border-bottom:1px solid var(--line);background:none;color:var(--ink);font:16px var(--sans);text-align:left;cursor:pointer}.regs button:hover,.regs button[aria-current=true]{color:var(--violet-ink);font-weight:600}.regs summary{width:100%;padding:0;border:0;border-bottom:2px solid var(--violet-ink);border-radius:0;font:700 19px var(--slab);justify-content:space-between}.regs summary:after{content:"+";font-size:24px}.regs details[open]>summary:after{content:"–"}.regs details details summary{font:600 16px var(--sans);border-bottom:1px solid var(--line);margin:0}
.time{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,1fr);gap:32px;overflow-x:auto;margin:0;padding:0 0 14px;list-style:none;scroll-snap-type:x proximity}.time li{scroll-snap-align:start}.time b{display:block;font:700 30px/1.1 var(--slab);color:var(--sun);margin-bottom:6px}
@media(max-width:900px){.cols3,.regs{grid-template-columns:minmax(0,1fr)}}`;

/** /schools shows the map first. /schools/kadena opens with that school, then the same map. */
export function Schools({ id }: { id?: string }) {
  const [sel, setSel] = useState(id ?? "yokosuka"), [show, setShow] = useState<"" | "open" | "closed">(""), panel = useRef<HTMLDivElement>(null);
  useEffect(() => { if (id) setSel(id); }, [id]);
  const [wide, setWide] = useState(true); useEffect(() => { setWide(innerWidth > 900); }, []);
  const line = (b: (typeof bases)[number]) => <button key={b.id} aria-current={b.id === sel} onClick={() => pick(b.id, true)}><span>{b.name}</span><span className="small">{b.closed ? life[b.id]?.to ? "closed " + life[b.id].to : "" : b.schools.length}</span></button>;
  const of = (r: string, closed: boolean) => bases.filter((b) => b.region === r && b.closed === closed).sort((a, b) => a.name.localeCompare(b.name));
  const pick = (x: string, jump = false) => { setSel(x); if (jump) panel.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" }); };
  const map = <SchoolMap sel={sel} pick={(x) => pick(x, !!id || innerWidth < 900)} show={show} setShow={setShow} />;
  const detail = <div ref={panel} style={{ scrollMarginTop: 90 }}><SchoolPanel id={sel} top={!!id} /></div>;
  return <><style>{style}</style><div className="wrap page" style={{ paddingBottom: 56 }}>{id ? <>{detail}<div style={{ marginTop: 56 }}>{map}</div></> : <><h1>Schools</h1>{map}<div style={{ marginTop: 40 }}>{detail}</div></>}</div>
    <section className="band violet"><div className="wrap"><h2>1821 to now</h2><ol className="time">{timeline.map((t) => <li key={t.y}><b>{t.y}</b>{t.t}</li>)}</ol><p className="small" style={{ color: "#d8c8f0", margin: "18px 0 0" }}>From {timelineSources.map(([n, u], i) => <span key={u}>{i ? " and " : ""}<a href={u}>{n}</a></span>)}</p></div></section>
    <section className="band"><div className="wrap"><h2>All of them</h2><div className="regs">{order.map((r) => <details key={r + wide} open={wide}><summary>{regionName[r]}</summary>{show !== "closed" && of(r, false).map(line)}{show !== "open" && <details open={show === "closed"}><summary>{of(r, true).length} defunct</summary>{of(r, true).map(line)}</details>}</details>)}</div>
      <p className="small" style={{ marginTop: 20 }}>Defunct elementary and middle schools aren’t here yet.</p></div></section></>;
}

function SchoolPanel({ id, top }: { id: string; top: boolean }) {
  const b = baseById(id), { me, api } = useApp(), [posts] = useLoad((a) => a.posts(), []), [members] = useLoad((a) => a.members(), []), [news] = useLoad((a) => a.news(), []);
  if (!b) return <div><h1>That school isn’t on the list</h1><Link href="/schools">See the map</Link></div>;
  const H = top ? "h1" : "h2", l = life[id], ok = me?.verified === "verified", mine = posts.filter((p) => p.base === id), hist = mine.filter((p) => p.kind === "history"), board = mine.filter((p) => p.kind !== "history"), stars = famous.filter((f) => f.base === id);
  const here = members.filter((m) => m.stops?.some((s) => s.base === id) || b.schools.some((s) => s === m.school)), about = newsAbout(news, b), pc = (y: number) => ((y - 1946) / (THIS_YEAR - 1946)) * 100;
  return <section className="panel" aria-live="polite"><div className="row" style={{ justifyContent: "space-between", alignItems: "end" }}><div><H style={{ margin: 0 }}>{b.name}</H><p style={{ margin: "6px 0 0" }}>{b.place}{l?.mascot ? `. ${l.mascot}${l.colors ? ", " + l.colors.toLowerCase() : ""}` : ""}</p></div><span className={"tag" + (b.closed ? "" : " on")}>{b.closed ? "Defunct" : "Active"}</span></div>
    {l ? <div className="life" role="img" aria-label={`High school here from ${l.from} to ${l.to ?? "now"}`}><i className={l.to ? "off" : ""} style={{ left: pc(l.from) + "%", width: Math.max(1, pc(l.to ?? THIS_YEAR) - pc(l.from)) + "%" }} /><b style={pc(l.from) > 60 ? { right: 100 - pc(l.to ?? THIS_YEAR) + "%" } : { left: pc(l.from) + "%" }}>{l.from} to {l.to ?? "now"}</b><span style={{ left: 0 }}>1946</span><span style={{ right: 0 }}>Today</span></div> : <div style={{ height: 20 }} />}
    <div className="tags" style={{ marginBottom: 28 }}>{b.schools.map((s) => <span key={s} className="tag">{s}</span>)}</div>
    <div className="cols3"><div><h3>History</h3>{hist.map((p) => <article key={p.id}><h4>{p.title}</h4><p>{p.body}</p>{p.source_url && <a className="small" href={p.source_url}>{/wikipedia/i.test(p.source_url) ? "From Wikipedia" : "Source"}</a>}</article>)}{!hist.length && <p>Not written yet.</p>}<PostForm base={id} /></div>
      <div><h3>Alumni</h3>{stars.map((f) => <article key={f.name}><h4>{f.name}{f.years ? `, ${f.years.replace("Class of", "class of")}` : ""}</h4><p>{f.known}. {f.role}</p><a className="small" href={f.src}>{f.srcName}</a></article>)}
        {here.slice(0, 8).map((m) => { const s = m.stops?.find((x) => x.base === id); return <Link key={m.slug} className="mini" href={"/members/" + m.slug}><Face m={m} /><span><b>{m.full_name}</b><small>{s ? `Here ${s.from ?? ""}${s.to ? "–" + s.to : ""}` : classOf(m)}</small></span></Link>; })}
        {!here.length && !stars.length && <p>Nobody from {shortName(b)} has joined yet.</p>}{!me && <Link href="/join" className="btn tiny">I went here</Link>}{me && me.stops && !me.stops.some((s) => s.base === id) && me.slug !== "moderator" && <WentHere id={id} />}</div>
      <div><h3>News</h3>{about.slice(0, 5).map((n) => <article key={n.url}><h4><a href={n.url}>{n.title}</a></h4><span className="small">{n.source}, {day(n.published)}</span></article>)}{!about.length && <p>No recent stories name {shortName(b)}.</p>}
        <h3 style={{ marginTop: 28 }}>Wins and memories</h3>{ok ? <>{board.map((p) => <article key={p.id}><h4>{p.title}{p.year ? `, ${p.year}` : ""}</h4><p>{p.body}</p>{p.source_url && <a className="small" href={p.source_url}>Read the story</a>}</article>)}{!board.length && <p>None yet.</p>}{api.demo && board.some((p) => !p.source_url) && <p className="sample">Posts without a story link are invented.</p>}</> : <p><Link href={me ? "/account/verify" : "/join"}>{me ? "Get verified" : "Join"}</Link> to read them.</p>}</div></div></section>;
}
function WentHere({ id }: { id: string }) {
  const { me, api } = useApp(), { act, busy, note } = useAct();
  return <div style={{ marginTop: 10 }}><button className="btn tiny" disabled={busy} onClick={() => act(async () => { await api.save({ stops: [...(me!.stops ?? []), { base: id }] }); })}>I went here</button>{note}</div>;
}
const kindName = { history: "History", victory: "Win", memory: "Memory", reunion: "Reunion" };
function PostForm({ base }: { base: string }) {
  const { me, api } = useApp(), { act, busy, note, done } = useAct(), blank = { kind: "memory" as keyof typeof kindName, title: "", body: "", year: "", source_url: "" }, [f, setF] = useState(blank);
  useEffect(() => { setF(blank); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [base]);
  if (me?.verified !== "verified") return null;
  return <details key={base}><summary>Add to this page</summary><form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.addPost({ kind: f.kind, base, title: f.title, body: f.body, year: +f.year || null, source_url: f.source_url || null }); setF(blank); return "Sent. A moderator reads it before it goes up."; }); }}>
    <div className="row" style={{ marginBottom: 14 }}>{(Object.keys(kindName) as (keyof typeof kindName)[]).map((k) => <button type="button" key={k} className={"btn tiny" + (f.kind === k ? " main" : "")} aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}>{kindName[k]}</button>)}</div>
    <div className="field"><label htmlFor="po-t">Title</label><input id="po-t" required maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
    <div className="field"><label htmlFor="po-d">What happened</label><textarea id="po-d" required maxLength={4000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /><p className="hint">Leave out current students’ names and anything about how a base is guarded.</p></div>
    <div className="two"><div className="field"><label htmlFor="po-y">Year</label><input id="po-y" type="number" min={1940} max={2050} value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} /></div><div className="field"><label htmlFor="po-s">Link to a source</label><input id="po-s" type="url" value={f.source_url} onChange={(e) => setF({ ...f, source_url: e.target.value })} /></div></div>{!done && note}<button className="btn main" disabled={busy}>Send</button></form>{done && note}</details>;
}
