"use client";
import { useState } from "react";
import { Link } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { Gate } from "@/components/ui";
import { bases, baseById, regionName } from "@/data/bases";
import { famous, timeline, timelineSources } from "@/data/history";

export function History() {
  const [posts] = useLoad((a) => a.posts(), []), [q, setQ] = useState(""), has = new Set(posts.filter((p) => p.kind === "history").map((p) => p.base));
  return <><style>{`.time{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:28px 32px;margin:0;padding:0;list-style:none}.time b{display:block;font:700 30px/1.1 var(--slab);color:var(--sun);margin-bottom:6px}.fame{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:0 48px}.fame li{border-top:1px solid var(--line);padding:20px 0}.fame h3{font-size:24px;margin:0 0 2px}.fame p{margin:0 0 6px}.fame .sch{font-weight:600;color:var(--violet-ink)}.regs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:40px}.regs li a{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--line);text-decoration:none;color:var(--ink)}.regs li a:hover{color:var(--violet-ink)}.camp{width:100%;aspect-ratio:16/9;object-fit:cover}@media(max-width:900px){.regs{grid-template-columns:minmax(0,1fr)}}`}</style>
    <div className="wrap page" style={{ paddingBottom: 48 }}><div className="split" style={{ alignItems: "end" }}><div><h1>Eighty years of school on base</h1><p className="lead">The schools began in 1946, in occupied Germany, Austria and Japan. At their peak they taught about 160,000 students at a time.</p></div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="camp" src={process.env.NEXT_PUBLIC_CAMPUS_PHOTO ?? "/campus.jpg"} alt="A DoDEA campus lit up at dusk, seen from the air" /></div></div>
    <section className="band violet"><div className="wrap"><h2>How it got here</h2><ol className="time">{timeline.map((t) => <li key={t.y}><b>{t.y}</b>{t.t}</li>)}</ol><p className="small" style={{ color: "#d8c8f0", marginTop: 28 }}>From {timelineSources.map(([n, u], i) => <span key={u}>{i ? " and " : ""}<a href={u}>{n}</a></span>)}.</p></div></section>
    <section className="band"><div className="wrap"><div className="head"><h2>You may know these alumni</h2><p>What each of them did while they were at a DoDEA or DoDDS school.</p></div>
      <ul className="fame">{famous.map((f) => <li key={f.name}><h3>{f.name}</h3><p>{f.known}</p><p className="sch"><Link href={"/history/" + f.base}>{f.school}</Link>, {f.place}{f.years ? ". " + f.years : ""}</p><p>{f.role}</p><p className="small">Source: <a href={f.src}>{f.srcName}</a></p></li>)}</ul></div></section>
    <section className="band wash"><div className="wrap"><div className="head"><h2>Find your school</h2><div style={{ flex: "0 1 340px" }}><label htmlFor="h-q">School, base or country</label><input id="h-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      <div className="regs">{(["americas", "europe", "pacific"] as const).map((r) => <div key={r}><h3>{regionName[r]}</h3><ul>{bases.filter((b) => b.region === r && [b.name, b.place, ...b.schools].join(" ").toLowerCase().includes(q.toLowerCase())).sort((a, b) => +a.closed - +b.closed || a.name.localeCompare(b.name)).map((b) => <li key={b.id}><Link href={"/history/" + b.id}><span>{b.name}{has.has(b.id) && <span className="tag" style={{ marginLeft: 8 }}>History</span>}</span><span className="small">{b.closed ? "Closed" : b.schools.length + (b.schools.length > 1 ? " schools" : " school")}</span></Link></li>)}</ul></div>)}</div>
      <p className="small" style={{ marginTop: 24 }}>Missing a school, especially a closed one? The closed list covers the larger high schools so far.</p></div></section></>;
}
export function BasePage({ id }: { id: string }) {
  const b = baseById(id), { me } = useApp(), [posts] = useLoad((a) => a.posts(), []), [members] = useLoad((a) => a.members(), []);
  if (!b) return <div className="wrap page"><h1>We don’t have that one</h1><Link href="/history">See all schools</Link></div>;
  const mine = posts.filter((p) => p.base === id), hist = mine.filter((p) => p.kind === "history"), rest = mine.filter((p) => p.kind !== "history"), who = famous.filter((f) => f.base === id), here = members.filter((m) => m.stops?.some((s) => s.base === id)), ok = me?.verified === "verified";
  return <div className="wrap page"><p><Link href="/history">All schools</Link></p><h1>{b.name}</h1><p className="lead">{b.place}. {b.closed ? "The high school here has closed." : `${b.schools.length} ${b.schools.length > 1 ? "schools" : "school"} today.`}</p><div className="tags" style={{ marginBottom: 36 }}>{b.schools.map((s) => <span key={s} className="tag">{s}</span>)}</div>
    <div className="split"><div><h2>History</h2>{hist.map((p) => <article key={p.id}><h3>{p.title}</h3><p>{p.body}</p>{p.source_url && <p className="small">Source: <a href={p.source_url}>{new URL(p.source_url).hostname.replace("www.", "").toLowerCase()}</a></p>}</article>)}
      {who.map((f) => <p key={f.name}><strong>{f.name}</strong> went to school here. {f.role}</p>)}{!hist.length && !who.length && <p>Nobody has written this one yet. When did it open, what was it called before, what do people still talk about?</p>}
      <PostForm base={id} kinds={["history", "memory", "victory", "reunion"]} /></div>
      <div><h2>People who were here</h2>{ok ? here.length ? <ul className="table">{here.map((m) => { const s = m.stops!.find((x) => x.base === id)!; return <li key={m.slug} style={{ padding: "12px 0" }}><Link href={"/members/" + m.slug}>{m.full_name}</Link><div className="small">{s.from}{s.to ? " to " + s.to : ""}. {m.headline}</div></li>; })}</ul> : <p>No one yet. Add this base to your card and you’ll be the first.</p> : <p>Verified members can see who lived here and when.</p>}
        {ok && !!rest.length && <><h2 style={{ marginTop: 36 }}>From the boards</h2>{rest.map((p) => <article key={p.id}><h3>{p.title}</h3><p>{p.body}</p></article>)}</>}</div></div></div>;
}
const kindName = { victory: "Victory", memory: "Memory", reunion: "Reunion", history: "School history" };
export function PostForm({ base, kinds }: { base?: string; kinds: (keyof typeof kindName)[] }) {
  const { me, api } = useApp(), { act, busy, note } = useAct(), blank = { kind: kinds[0], base: base ?? "", title: "", body: "", year: "", source_url: "" }, [f, setF] = useState(blank);
  if (me?.verified !== "verified") return <p className="small">Verified members can add to this.</p>;
  return <details><summary>Add something</summary><form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.addPost({ kind: f.kind, base: f.base, title: f.title, body: f.body, year: +f.year || null, source_url: f.source_url || null }); setF({ ...blank, base: f.base }); return "Sent. It appears once a moderator has read it."; }); }}>
    <div className="two"><div className="field"><label htmlFor="po-k">Type</label><select id="po-k" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as never })}>{kinds.map((k) => <option key={k} value={k}>{kindName[k]}</option>)}</select></div><div className="field"><label htmlFor="po-y">Year</label><input id="po-y" type="number" min={1940} max={2050} value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} /></div></div>
    {!base && <div className="field"><label htmlFor="po-b">Base</label><select id="po-b" required value={f.base} onChange={(e) => setF({ ...f, base: e.target.value })}><option value="">Choose a base</option>{bases.slice().sort((a, b) => a.name.localeCompare(b.name)).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
    <div className="field"><label htmlFor="po-t">Title</label><input id="po-t" required maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div><div className="field"><label htmlFor="po-d">What happened</label><textarea id="po-d" required maxLength={4000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /><p className="hint">Leave out current students’ names, unit movements and anything about how a base is guarded.</p></div>
    <div className="field"><label htmlFor="po-s">Link to a source, if there is one</label><input id="po-s" type="url" value={f.source_url} onChange={(e) => setF({ ...f, source_url: e.target.value })} /></div>{note}<button className="btn main" disabled={busy}>Send for review</button></form></details>;
}
export function Community() {
  const { me, api } = useApp(), [posts] = useLoad((a) => a.posts(), []), [k, setK] = useState(""), ok = me?.verified === "verified", list = posts.filter((p) => p.kind !== "history" && (!k || p.kind === k));
  return <div className="wrap page"><h1>Community</h1><p className="lead">Far East and Euros titles, reunions, and things nobody else would get.</p>
    {!ok ? <Gate2 /> : <><div className="row" style={{ margin: "22px 0" }}>{([["", "Everything"], ["victory", "Victories"], ["memory", "Memories"], ["reunion", "Reunions"]] as const).map(([v, t]) => <button key={v} className={"btn tiny" + (k === v ? " main" : "")} aria-pressed={k === v} onClick={() => setK(v)}>{t}</button>)}</div>
      <PostForm kinds={["victory", "memory", "reunion"]} />
      <div className="table" style={{ marginTop: 20 }}>{list.map((p) => <article key={p.id} className="sch2"><div><Link href={"/history/" + p.base}><strong>{baseById(p.base)?.name}</strong></Link><div className="small">{kindName[p.kind]}{p.year ? ", " + p.year : ""}</div></div><div><h3 style={{ marginBottom: 4 }}>{p.title}</h3><p style={{ margin: 0 }}>{p.body}</p>{p.source_url && <a className="small" href={p.source_url}>Read the story</a>}</div></article>)}</div>
      {api.demo && <p className="sample" style={{ marginTop: 14 }}>Victories are real results from Stars and Stripes. Memories and reunions are invented for the preview.</p>}</>}
    <style>{`.sch2{display:grid;grid-template-columns:200px minmax(0,1fr);gap:8px 28px}@media(max-width:700px){.sch2{grid-template-columns:minmax(0,1fr)}}`}</style></div>;
}
const Gate2 = () => <div style={{ marginTop: 24 }}><Gate what="The community board" /></div>;
