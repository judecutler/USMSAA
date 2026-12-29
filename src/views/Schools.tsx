"use client";
import { useEffect, useRef, useState } from "react";
import { Link, useGo } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { Face, classOf, day } from "@/components/ui";
import { SchoolHonors } from "@/components/Records";
import { Yearbooks } from "@/components/Yearbooks";
import { historyUrl, useBooks } from "@/lib/yearbooks";
import { SchoolMap } from "@/components/RegionMap";
import { areaOf, baseById, bases, life, shortName, THIS_YEAR } from "@/data/bases";
import { leadSchool, resolvePlace, schoolFromText, schoolsAt, type SchoolRow } from "@/data/schools";
import { famous, newsAbout, timeline, timelineSources } from "@/data/history";

const style = `.panel{border-top:4px solid var(--violet-ink);padding-top:24px}.panel h2{margin:0}.sw{display:flex;flex-wrap:wrap;gap:4px 22px;margin:14px 0 0}.sw button{min-height:44px;padding:0;border:0;border-bottom:3px solid transparent;background:none;color:var(--violet-ink);font:600 16px var(--sans);cursor:pointer}.sw button:hover{border-color:var(--line)}.sw button[aria-pressed=true]{border-color:var(--sun);color:var(--ink)}.life{position:relative;height:30px;margin:26px 0 56px;border-bottom:2px solid var(--line)}.life i{position:absolute;bottom:-2px;height:14px;background:var(--sun);border:1.5px solid var(--on-sun)}.life i.off{background:var(--line);border-color:var(--soft)}.life span{position:absolute;bottom:-28px;font-size:14px;color:var(--soft)}.life b{position:absolute;bottom:16px;font-size:15px;white-space:nowrap}
.cols3{margin-top:40px;display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr);gap:32px 44px}.cols3 h3{font-size:21px;margin:0 0 12px}.cols3 article{margin-bottom:20px}.cols3 h4{margin:0 0 4px;font:700 17px/1.3 var(--sans)}.cols3 p{margin:0 0 6px}.mini{display:flex;gap:12px;align-items:center;padding:9px 0;color:var(--ink);text-decoration:none}.mini .face{width:42px;height:42px;font-size:15px}.mini:hover b{text-decoration:underline}.mini small{display:block;font-size:14px;color:var(--soft)}
.bases{columns:3;column-gap:44px}.bases section{break-inside:avoid;padding:14px 0 16px;border-top:1px solid var(--line)}.bases h3{margin:0 0 2px;font:600 15px var(--sans);color:var(--soft)}.bases h3 .small{font-weight:400}.bases a{display:block;padding:5px 0;color:var(--ink);text-decoration:none}.bases a.hs{font:700 20px/1.25 var(--slab)}.bases a:hover{text-decoration:underline}.bases a[aria-current]{color:var(--violet-ink);text-decoration:underline;text-decoration-color:var(--sun);text-decoration-thickness:3px}.bases summary{padding:0;border:0;min-height:36px;font:600 15px var(--sans);color:var(--violet-ink)}
.time{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,1fr);gap:32px;overflow-x:auto;margin:0;padding:0 0 14px;list-style:none;scroll-snap-type:x proximity}.time li{scroll-snap-align:start}.time b{display:block;font:700 30px/1.1 var(--slab);color:var(--sun);margin-bottom:6px}
@media(max-width:900px){.cols3{grid-template-columns:minmax(0,1fr)}.bases{columns:2}.bases a{padding:9px 0}}@media(max-width:600px){.bases{columns:1}}`;

/** /schools shows the map first. /schools/ej-king-middle-high opens with that school, then the same map. Community ids work too. */
export function Schools({ id }: { id?: string }) {
  const go = useGo(), [local, setLocal] = useState("ej-king-middle-high"), [show, setShow] = useState<"" | "open" | "closed">(""), panel = useRef<HTMLDivElement>(null);

  const here = resolvePlace(id ?? local), sel = here?.school;
  // On a school's own page the address follows the choice, so it can be shared. On the map page the panel changes in place.
  const choose = (x: string) => (id ? go("/schools/" + x) : setLocal(x));
  const pick = (base: string) => { choose(leadSchool(baseById(base)!).id); if (!id && panel.current && panel.current.getBoundingClientRect().top > innerHeight * .55) panel.current.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" }); };
  const archive = <Link href="/archive" className="btn main">Far East and Euros</Link>;
  const map = <SchoolMap sel={here?.base.id ?? ""} pick={pick} show={show} setShow={setShow} near={!!id} />;
  const detail = <div ref={panel} style={{ scrollMarginTop: 90 }}>{sel ? <SchoolPanel school={sel} top={!!id} choose={choose} /> : <><h1>That school isn’t on the list</h1><p>Find it on the map, or look through the bases below.</p></>}</div>;
  // The base is the heading and its schools sit under it, the high school first.
  const link = (s: SchoolRow) => <Link key={s.id} href={"/schools/" + s.id} className={isHigh(s) ? "hs" : ""} aria-current={s.id === sel?.id ? "true" : undefined}>{s.name}</Link>;
  const listed = bases.filter((b) => !show || b.closed === (show === "closed")).sort((a, b) => shortName(a).localeCompare(shortName(b)));
  return <><style>{style}</style><div className="wrap page" style={{ paddingBottom: 56 }}>{id ? <>{detail}<div style={{ marginTop: 56 }}><div className="head"><h2>Every school on a map</h2>{archive}</div>{map}</div></> : <><div className="head"><h1 style={{ margin: 0 }}>Schools</h1>{archive}</div>{map}<div style={{ marginTop: 40 }}>{detail}</div></>}</div>
    <section className="band violet"><div className="wrap"><h2>1821 to now</h2><ol className="time" tabIndex={0} aria-label="Timeline, scrolls sideways">{timeline.map((t) => <li key={t.y}><b>{t.y}</b>{t.t}</li>)}</ol><p className="small" style={{ color: "#d8c8f0", margin: "18px 0 0" }}>From {timelineSources.map(([n, u], i) => <span key={u}>{i ? " and " : ""}<a href={u}>{n}</a></span>)}</p></div></section>
    <section className="band"><div className="wrap"><h2>Every base and its schools</h2><div className="bases">{listed.map((b) => { const all = schoolsAt(b.id), high = all.filter(isHigh), rest = all.filter((s) => !isHigh(s)), to = life[b.id]?.to;
      return <section key={b.id}><h3>{shortName(b)}{b.closed && <span className="small"> closed{to ? ` ${to}` : ""}</span>}</h3>{high.map(link)}{rest.length > 2 && high.length ? <details open={rest.some((s) => s.id === sel?.id) || undefined}><summary>{rest.length} elementary and middle</summary>{rest.map(link)}</details> : rest.map(link)}</section>; })}</div>
      <p className="small" style={{ marginTop: 20 }}>Defunct elementary and middle schools aren’t here yet.</p></div></section></>;
}
const isHigh = (s: SchoolRow) => s.level === "high" || s.level === "unit";

function SchoolPanel({ school, top, choose }: { school: SchoolRow; top: boolean; choose: (id: string) => void }) {
  useBooks(); const id = school.base, b = baseById(id)!, { me, api } = useApp(), [posts] = useLoad((a) => a.posts(), []), [members] = useLoad((a) => a.members(), []), [news] = useLoad((a) => a.news(), []);
  // Dates, mascots and famous alumni are on record for the high school only.
  const H = top ? "h1" : "h2", all = schoolsAt(id), lead = school.id === all[0].id, l = lead ? life[id] : undefined, ok = me?.verified === "verified", mine = posts.filter((p) => p.base === id), hist = mine.filter((p) => p.kind === "history"), board = mine.filter((p) => p.kind === "memory" || p.kind === "reunion"), stars = lead ? famous.filter((f) => f.base === id) : [];
  const here = members.filter((m) => m.stops?.some((s) => s.base === id) || (m.school && schoolFromText(m.school)?.base === id)), about = newsAbout(news, b), pc = (y: number) => ((y - 1946) / (THIS_YEAR - 1946)) * 100;
  return <section className="panel" aria-live="polite"><div className="row" style={{ justifyContent: "space-between", alignItems: "end" }}><div><H style={{ margin: 0 }}>{school.name}</H><p style={{ margin: "6px 0 0" }}>{areaOf(b)}{l?.mascot ? `. ${l.mascot}${l.colors ? ", " + l.colors.toLowerCase() : ""}` : ""}</p></div><span className={"tag" + (b.closed ? "" : " on")}>{b.closed ? "Defunct" : "Active"}</span></div>
    {all.length > 1 && <div className="sw" role="group" aria-label={`Schools at ${shortName(b)}`}>{all.map((s) => <button key={s.id} aria-pressed={s.id === school.id} onClick={() => choose(s.id)}>{s.name}</button>)}</div>}
    {l ? <div className="life" role="img" aria-label={`High school here from ${l.from} to ${l.to ?? "now"}`}><i className={l.to ? "off" : ""} style={{ left: pc(l.from) + "%", width: Math.max(1, pc(l.to ?? THIS_YEAR) - pc(l.from)) + "%" }} /><b style={pc(l.from) > 60 ? { right: 100 - pc(l.to ?? THIS_YEAR) + "%" } : { left: pc(l.from) + "%" }}>{l.from} to {l.to ?? "now"}</b><span style={{ left: 0 }}>1946</span><span style={{ right: 0 }}>Today</span></div> : <div style={{ height: 20 }} />}
    <Yearbooks school={school.id} /><SchoolHonors school={school.id} />
    <div className="cols3"><div><h3>{historyUrl(school.id) ? <a href={historyUrl(school.id)!}>History</a> : "History"}</h3>{hist.map((p) => <article key={p.id}><h4>{p.title}</h4><p>{p.body}</p>{p.source_url && <a className="small" href={p.source_url}>{/wikipedia/i.test(p.source_url) ? "From Wikipedia" : "Source"}</a>}</article>)}{!hist.length && !historyUrl(school.id) && <p>Not written yet.</p>}<PostForm base={id} /></div>
      <div><h3>Alumni</h3>{stars.map((f) => <article key={f.name}><h4>{f.name}{f.years ? `, ${f.years.replace("Class of", "class of")}` : ""}</h4><p>{f.known}. {f.role}</p><a className="small" href={f.src}>{f.srcName}</a></article>)}
        {here.slice(0, 8).map((m) => { const s = m.stops?.find((x) => x.base === id); return <Link key={m.slug} className="mini" href={"/members/" + m.slug}><Face m={m} /><span><b>{m.full_name}</b><small>{s ? `Here ${s.from ?? ""}${s.to ? "–" + s.to : ""}` : classOf(m)}</small></span></Link>; })}
        {!here.length && !stars.length && <p>Nobody from {school.short} has joined yet.</p>}{!me && <Link href="/join" className="btn tiny">I went here</Link>}{me && me.stops && !me.stops.some((s) => s.base === id) && me.slug !== "moderator" && <WentHere id={id} />}</div>
      <div><h3>News</h3>{about.slice(0, 5).map((n) => <article key={n.url}><h4><a href={n.url}>{n.title}</a></h4><span className="small">{n.source}, {day(n.published)}</span></article>)}{!about.length && <p>No recent stories name {shortName(b)}.</p>}
        <h3 style={{ marginTop: 28 }}>Memories and reunions</h3>{ok ? <>{board.map((p) => <article key={p.id}><h4>{p.title}{p.year ? `, ${p.year}` : ""}</h4><p>{p.body}</p>{p.source_url && <a className="small" href={p.source_url}>Read the story</a>}</article>)}{!board.length && <p>None yet.</p>}{api.demo && board.some((p) => !p.source_url) && <p className="sample">Posts without a story link are invented.</p>}</> : <p><Link href={me ? "/account/verify" : "/join"}>{me ? "Get verified" : "Join"}</Link> to read them.</p>}</div></div></section>;
}
function WentHere({ id }: { id: string }) {
  const { me, api } = useApp(), { act, busy, note } = useAct();
  return <div style={{ marginTop: 10 }}><button className="btn tiny" disabled={busy} onClick={() => act(async () => { await api.save({ stops: [...(me!.stops ?? []), { base: id }] }); })}>I went here</button>{note}</div>;
}
const kindName = { memory: "Memory", reunion: "Reunion", history: "History" };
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
