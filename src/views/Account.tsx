"use client";
import { useEffect, useRef, useState } from "react";
import { Link, useGo } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { MemberCard, SchoolInput } from "@/components/ui";
import { ContactSettings } from "@/components/ContactSettings";
import { Progress } from "@/components/Progress";
import { bases, regionName, shortName } from "@/data/bases";
import { leadSchool, schoolFromText } from "@/data/schools";
import { areaList } from "@/components/RegionMap";
import { isAdult, openName, topicList } from "@/lib/config";
import { fromCsv, readExport, type Imported } from "@/lib/linkedin";
import { unfinished } from "@/lib/progress";
import { Basics, Door } from "./Join";
import { Verify, VouchRequests } from "./Verify";
import { Inbox } from "./Inbox";
import { Hours } from "./Hours";
import { activities } from "@/lib/archive";
import type { Me, OpenTo } from "@/lib/types";

const tabs = [["card", "My card"], ["verify", "Verification"], ["inbox", "Messages"], ["hours", "Service hours"]] as const;
export function Account({ start }: { start?: string }) {
  const { me, ready } = useApp(), [conns] = useLoad((a) => a.connections(), []), go = useGo(), tab = tabs.find(([k]) => k === start)?.[0], setTab = (k: string) => go("/account/" + k);
  if (!me) return ready ? <Door /> : <div className="wrap page"><h1>Loading</h1></div>;
  // Signed in through LinkedIn or a half-finished sign-up: the three questions come before anything else.
  if (unfinished(me)) return <Door><Basics me={me} /></Door>;
  const waiting = conns.filter((c) => c.state === "pending" && !c.outgoing).length, cur = tab ?? (waiting ? "inbox" : "card");
  return <div className="wrap page"><h1 style={{ margin: 0 }}>{me.full_name}</h1>
    {me.verified !== "verified" && cur !== "verify" && <p className="small" style={{ margin: "6px 0 0" }}>{me.verified === "pending" ? "In review. You’re hidden from search until that’s done." : isAdult(me.adult_on) ? "Hidden from search until you’re verified." : "Hidden from everyone."}</p>}
    {cur !== "verify" && <div style={{ marginTop: 20 }}><VouchRequests /></div>}
    <div className="row" role="tablist" style={{ margin: "18px 0 28px" }}>{tabs.filter(([k]) => k !== "hours" || isAdult(me.adult_on)).map(([k, t]) => <button key={k} role="tab" aria-selected={cur === k} className={"btn tiny" + (cur === k ? " main" : "")} onClick={() => setTab(k)}>{t}{k === "inbox" && waiting ? ` (${waiting} new)` : ""}</button>)}</div>
    {cur === "card" ? <Card key={me.slug} me={me} /> : cur === "verify" ? <Verify me={me} /> : cur === "hours" ? <Hours me={me} /> : <Inbox list={conns} />}</div>;
}

const sampleExport = { "Profile.csv": "First Name,Last Name,Headline,Summary\nSam,Rivera,\"Logistics manager, ocean freight\",\"Grew up on four bases, now I move containers.\"", "Positions.csv": "Company Name,Title,Description,Location,Started On,Finished On\nHarbor Line,Logistics Manager,,Norfolk,Mar 2021,\nHarbor Line,Analyst,,Norfolk,Jun 2018,Mar 2021", "Education.csv": "School Name,Start Date,End Date,Notes,Degree Name\nOld Dominion University,2014,2018,,B.S. Supply Chain Management" };
function Card({ me }: { me: Me }) {
  const { api } = useApp(), imp = useAct(), [init] = useState<Me>(() => ({ ...me, full_name: me.asked_name ?? me.full_name })), [f, setF] = useState<Me>(init), [kept, setKept] = useState<Me>(me), [touched, setTouched] = useState(false), [got, setGot] = useState("");
  const set = <K extends keyof Me>(k: K, v: Me[K]) => setF((x) => ({ ...x, [k]: v })), adult = isAdult(me.adult_on), stops = f.stops ?? [], facts = f.fun_facts ?? [];
  const flip = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const apply = (d: Imported) => { setF((x) => ({ ...x, headline: d.headline || x.headline, bio: x.bio || d.bio, career: d.career?.length ? d.career : x.career, education: d.education?.length ? d.education : x.education })); setGot(`Filled in ${[d.headline && "headline", d.career && `${d.career.length} job${d.career.length > 1 ? "s" : ""}`, d.education && `${d.education.length} college${d.education.length > 1 ? "s" : ""}`].filter(Boolean).join(", ")}. Undo if it looks wrong.`); };
  // Saves by itself a moment after the last change. Undo steps back through what was saved.
  const saved = useRef<Me>(init), past = useRef<Me[]>([]), [state, setState] = useState(""), text = JSON.stringify(f);
  useEffect(() => {
    if (text === JSON.stringify(saved.current)) return;
    const t = setTimeout(async () => { try { await save(f); past.current.push(saved.current); saved.current = f; setKept(f); setState("Saved"); } catch (e) { setState((e as Error).message); } }, 700);
    return () => clearTimeout(t); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const last = useRef(f); last.current = f;
  // Leaving within that moment still saves.
  useEffect(() => () => { if (JSON.stringify(last.current) !== JSON.stringify(saved.current)) save(last.current).catch(() => {}); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const undo = async () => { const p = past.current.pop(); if (!p) return; saved.current = p; setF(p); setKept(p); await save(p); setState(past.current.length ? "Undone" : "Back to where you started"); };
  const save = async (f: Me) => {
    const { full_name, role, headline, bio, school, class_year, career, education, stops, fun_facts, open_to, topics, sports, area, linkedin, visibility } = f;
    if (full_name.trim().length < 2) throw new Error("Your name can’t be empty.");
    if (linkedin && !/^https:\/\/([a-z]+\.)?linkedin\.com\//.test(linkedin)) throw new Error("The LinkedIn link should start with https://www.linkedin.com/");
    await api.save({ full_name, role, headline, bio, school, class_year: yr(class_year ?? undefined) ?? null, career: career.filter((c) => c.title || c.org), education: education.filter((c) => c.school), stops: (stops ?? []).filter((s) => s.base).map((s) => ({ base: s.base, from: yr(s.from), to: yr(s.to) })), fun_facts: (fun_facts ?? []).filter(Boolean), open_to, topics, sports: sports ?? [], area, linkedin: linkedin || null, visibility });};
  const yr = (n?: number) => (n && n > 1939 && n < 2051 ? n : undefined);
  const home = schoolFromText(f.school ?? "")?.base ?? "", contactSeen = () => { setTouched(true); try { localStorage.setItem("contact-set", me.slug); } catch { /* only affects the clock */ } };
  useEffect(() => { try { if (localStorage.getItem("contact-set") === me.slug) setTouched(true); } catch { /* same */ } }, [me.slug]);
  return <><Progress me={{ ...kept, verified: me.verified, adult_on: me.adult_on }} contactTouched={touched} /><div className="split"><div><form onSubmit={(e) => e.preventDefault()}>
    <div className="wash" style={{ padding: 20, marginBottom: 28 }}><h3>Fill this in from LinkedIn</h3><p className="small">On LinkedIn, open Settings, then Data privacy, then Get a copy of your data. Choose the .zip they email you. It’s read on your device and never uploaded.</p>
      <div className="row"><label className="btn tiny" style={{ margin: 0 }}>Choose LinkedIn file<input type="file" accept=".zip,.csv" multiple style={{ position: "absolute", width: 1, height: 1, opacity: 0, minHeight: 0, padding: 0 }} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; if (l.length) imp.act(async () => { apply(await readExport(l)); }); }} /></label>
        {api.demo && <button type="button" className="btn tiny" onClick={() => apply(fromCsv(sampleExport))}>Try a sample file</button>}</div>{imp.note}{got && <p className="msg" role="status">{got}</p>}</div>
    <div className="field"><label htmlFor="a-name">Full name</label><input id="a-name" required value={f.full_name} onChange={(e) => set("full_name", e.target.value)} />{me.verified === "verified" && f.full_name.trim() !== me.full_name && <p className="hint" role="status">A moderator checks new names. Your card says {me.full_name} until then.</p>}</div>
    <div className="field"><label htmlFor="a-head">What you do, in one line</label><input id="a-head" maxLength={140} value={f.headline ?? ""} onChange={(e) => set("headline", e.target.value)} /></div>
    <div className="two"><div className="field"><label htmlFor="a-school">Last DoDEA school</label><SchoolInput id="a-school" value={f.school ?? ""} onChange={(v) => set("school", v)} /></div><div className="field"><label htmlFor="a-class">Class year</label><input id="a-class" type="number" min={1940} max={2050} value={f.class_year ?? ""} onChange={(e) => set("class_year", +e.target.value || null)} /></div></div>
    <div className="field"><label htmlFor="a-bio">About you</label><textarea id="a-bio" maxLength={1200} value={f.bio ?? ""} onChange={(e) => set("bio", e.target.value)} /></div>
    <List id="a-stops" title="Where you lived" hint="Only verified members see these." items={stops} set={(v) => set("stops", v)} blank={{ base: stops.some((x) => x.base === home) ? "" : home }} add="Add a place" draw={(s, up, i) => <><select aria-label="School and place" value={s.base} onChange={(e) => up({ ...s, base: e.target.value })}><option value="">Choose a school</option><PlaceOptions /></select><input aria-label="From year" type="number" placeholder="From" value={s.from ?? ""} onChange={(e) => up({ ...s, from: +e.target.value || undefined })} id={"a-from" + i} /><input aria-label="To year" type="number" placeholder="To" value={s.to ?? ""} onChange={(e) => up({ ...s, to: +e.target.value || undefined })} /></>} cols="minmax(0,2fr) 1fr 1fr auto" />
    <List id="a-work" title="Work" items={f.career} set={(v) => set("career", v)} blank={{ title: "", org: "" }} add="Add a job" draw={(s, up) => <><input aria-label="Job title" placeholder="Title" value={s.title} onChange={(e) => up({ ...s, title: e.target.value })} /><input aria-label="Employer" placeholder="Employer" value={s.org} onChange={(e) => up({ ...s, org: e.target.value })} /></>} cols="1fr 1fr auto" />
    <List id="a-college" title="College, training or service" items={f.education} set={(v) => set("education", v)} blank={{ school: "" }} add="Add a school" draw={(s, up) => <><input aria-label="School or program" placeholder="School or program" value={s.school} onChange={(e) => up({ ...s, school: e.target.value })} /><input aria-label="Degree or trade" placeholder="Degree or trade" value={s.degree ?? ""} onChange={(e) => up({ ...s, degree: e.target.value })} /></>} cols="1fr 1fr auto" />
    <List id="a-facts" title="Fun facts" hint="Only verified members see these." items={facts} set={(v) => set("fun_facts", v)} blank="" add="Add a fun fact" draw={(s, up) => <input aria-label="Fun fact" maxLength={140} value={s} onChange={(e) => up(e.target.value)} />} cols="1fr auto" />
    {adult && <fieldset className="picks"><legend>I’m open to</legend>{(Object.keys(openName) as OpenTo[]).map((k) => <label key={k} className="pick"><input type="checkbox" checked={f.open_to.includes(k)} onChange={() => set("open_to", flip(f.open_to, k))} />{openName[k]}</label>)}</fieldset>}
    <fieldset className="picks" id="a-topics"><legend>{adult ? "I can help with" : "I want to know about"}</legend>{topicList.map((k) => <label key={k} className="pick"><input type="checkbox" checked={f.topics.includes(k)} onChange={() => set("topics", flip(f.topics, k))} />{k}</label>)}</fieldset>
    <details className="picks" id="a-sports" style={{ marginBottom: 24 }}><summary>Varsity letters{f.sports?.length ? ` (${f.sports.length})` : ""}</summary><p className="hint">What you played or did, up to 12. Medals get added when you claim a result in the archive.</p>{activities.map((a) => <label key={a.id} className="pick"><input type="checkbox" checked={!!f.sports?.includes(a.id)} disabled={!f.sports?.includes(a.id) && (f.sports?.length ?? 0) >= 12} onChange={() => set("sports", flip(f.sports ?? [], a.id))} />{a.name}</label>)}</details>
    <div className="two"><div className="field"><label htmlFor="a-area">Where you live now</label><select id="a-area" value={f.area ?? ""} onChange={(e) => set("area", e.target.value || null)}><option value="">Prefer not to say</option>{areaList.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><p className="hint">State or country only. Adds one to the map.</p></div>
      <div className="field"><label htmlFor="a-li">LinkedIn link</label><input id="a-li" type="url" placeholder="https://www.linkedin.com/in/…" value={f.linkedin ?? ""} onChange={(e) => set("linkedin", e.target.value)} /></div></div>
    <fieldset className="picks" style={{ flexDirection: "column" }}><legend>Who can see my card</legend>{!adult ? <p className="small">Nobody, until you turn 18. When you ask someone for advice they see your first name only.</p> : <>
      <label className="pick"><input type="radio" name="vis" checked={f.visibility === "private"} onChange={() => set("visibility", "private")} />Verified members only</label>
      <label className="pick"><input type="radio" name="vis" checked={f.visibility === "public"} onChange={() => set("visibility", "public")} />Everyone, including Google. Where you lived, fun facts and where you are now stay hidden.</label></>}</fieldset>
    <div className="saved" role="status">{state && <>{state}{!!past.current.length && <button type="button" className="maplink" onClick={undo}>Undo</button>}</>}</div></form>
    <div id="a-contact" style={{ marginTop: 32 }} onClick={contactSeen}><ContactSettings /></div><Leave /></div>
    <aside className="filters"><style>{`.saved{position:sticky;bottom:12px;min-height:44px;display:flex;align-items:center;gap:6px;padding-left:14px;background:var(--paper);border-top:2px solid var(--violet-ink)}.saved:empty{visibility:hidden}@media(max-width:900px){.saved{bottom:60px}}`}</style><MemberCard m={{ ...f, full_name: me.verified === "verified" ? me.full_name : f.full_name, stops: stops.filter((s) => s.base) }} /></aside></div></>;
}
function Leave() {
  const { api } = useApp(), go = useGo(), { act, busy, note } = useAct(), [sure, setSure] = useState("");
  return <details style={{ marginTop: 40 }}><summary>Delete my account</summary><form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.deleteAccount(sure.trim().toLowerCase()); go("/"); }); }}>
    <p>This removes your profile, messages, claims and documents. It can’t be undone. Archive results you added stay, without your name on them.</p>
    <div className="field"><label htmlFor="a-sure">Type delete to confirm</label><input id="a-sure" autoComplete="off" value={sure} onChange={(e) => setSure(e.target.value)} /></div>{note}
    <button className="btn" disabled={busy || sure.trim().toLowerCase() !== "delete"}>Delete my account</button></form></details>;
}
/** Listed by the school people remember, with the community after it. The community is what's saved. */
const places = (["americas", "europe", "pacific"] as const).map((r) => [r, bases.filter((b) => b.region === r).map((b) => ({ id: b.id, text: [leadSchool(b)?.short, shortName(b)].filter(Boolean).join(", ") + (b.closed ? " (closed)" : "") })).sort((a, b) => a.text.localeCompare(b.text))] as const);
const PlaceOptions = () => <>{places.map(([r, l]) => <optgroup key={r} label={regionName[r]}>{l.map((b) => <option key={b.id} value={b.id}>{b.text}</option>)}</optgroup>)}</>;
function List<T>({ id, title, hint, items, set, blank, add, draw, cols }: { id: string; title: string; hint?: string; items: T[]; set: (v: T[]) => void; blank: T; add: string; cols: string; draw: (v: T, up: (v: T) => void, i: number) => React.ReactNode }) {
  return <div className="field" id={id}><span className="label">{title}</span>{hint && <p className="hint" style={{ margin: "0 0 8px" }}>{hint}</p>}
    {items.map((x, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: cols, gap: 8, marginBottom: 8 }}>{draw(x, (v) => set(items.map((y, j) => (j === i ? v : y))), i)}<button type="button" className="btn tiny" aria-label={`Remove ${title.toLowerCase()} ${i + 1}`} onClick={() => set(items.filter((_, j) => j !== i))}>Remove</button></div>)}
    <button type="button" data-add className="btn tiny" onClick={() => set([...items, structuredClone(blank)])}>{add}</button></div>;
}
