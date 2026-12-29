"use client";
import { useEffect, useRef, useState } from "react";
import { Link, useGo } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { BaseOptions, MemberCard, SchoolInput } from "@/components/ui";
import { areaList } from "@/components/RegionMap";
import { adultOn, isAdult, openName, schoolDomains, topicList } from "@/lib/config";
import { fromCsv, readExport, type Imported } from "@/lib/linkedin";
import type { Connection, Me, OpenTo, VerifyMethod } from "@/lib/types";

const tabs = [["card", "My card"], ["verify", "Verification"], ["inbox", "Messages"]] as const;
export function Account({ start }: { start?: string }) {
  const { me, ready } = useApp(), [conns] = useLoad((a) => a.connections(), []), go = useGo(), tab = tabs.find(([k]) => k === start)?.[0], setTab = (k: string) => go("/account/" + k);
  if (!me) return <div className="wrap page"><h1>{ready ? "You’re signed out" : "Loading"}</h1>{ready && <div className="row"><Link className="btn main" href="/join">Join</Link><Link className="btn" href="/signin">Sign in</Link></div>}</div>;
  const waiting = conns.filter((c) => c.state === "pending" && !c.outgoing).length, cur = tab ?? (waiting ? "inbox" : "card");
  return <div className="wrap page"><h1 style={{ margin: 0 }}>{me.full_name}</h1>
    {me.verified !== "verified" && cur !== "verify" && <div className="msg row" style={{ justifyContent: "space-between" }}><span>{me.verified === "pending" ? "We’re reviewing your documents. You’re not listed until that’s done." : "You’re not listed yet. Verify your DoDEA connection to appear in search and see private profiles."}</span>{me.verified === "unverified" && <button className="btn tiny" onClick={() => setTab("verify")}>Verify now</button>}</div>}
    <div className="row" role="tablist" style={{ margin: "18px 0 28px" }}>{tabs.map(([k, t]) => <button key={k} role="tab" aria-selected={cur === k} className={"btn tiny" + (cur === k ? " main" : "")} onClick={() => setTab(k)}>{t}{k === "inbox" && waiting ? ` (${waiting} new)` : ""}</button>)}</div>
    {cur === "card" ? <Card key={me.slug} me={me} /> : cur === "verify" ? <Verify me={me} /> : <Inbox list={conns} />}</div>;
}

const sampleExport = { "Profile.csv": "First Name,Last Name,Headline,Summary\nSam,Rivera,\"Logistics manager, ocean freight\",\"Grew up on four bases, now I move containers.\"", "Positions.csv": "Company Name,Title,Description,Location,Started On,Finished On\nHarbor Line,Logistics Manager,,Norfolk,Mar 2021,\nHarbor Line,Analyst,,Norfolk,Jun 2018,Mar 2021", "Education.csv": "School Name,Start Date,End Date,Notes,Degree Name\nOld Dominion University,2014,2018,,B.S. Supply Chain Management" };
function Card({ me }: { me: Me }) {
  const { api } = useApp(), { act, busy, note } = useAct(), imp = useAct(), [f, setF] = useState<Me>(me), [birth, setBirth] = useState(""), [got, setGot] = useState("");
  const set = <K extends keyof Me>(k: K, v: Me[K]) => setF((x) => ({ ...x, [k]: v })), adult = isAdult(me.adult_on), stops = f.stops ?? [], facts = f.fun_facts ?? [];
  const flip = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const apply = (d: Imported) => { setF((x) => ({ ...x, headline: d.headline || x.headline, bio: x.bio || d.bio, career: d.career?.length ? d.career : x.career, education: d.education?.length ? d.education : x.education })); setGot(`Filled in ${[d.headline && "headline", d.career && `${d.career.length} job${d.career.length > 1 ? "s" : ""}`, d.education && `${d.education.length} college${d.education.length > 1 ? "s" : ""}`].filter(Boolean).join(", ")}. Undo if it looks wrong.`); };
  // Saves by itself a moment after the last change. Undo steps back through what was saved.
  const saved = useRef<Me>(me), past = useRef<Me[]>([]), [state, setState] = useState(""), text = JSON.stringify(f);
  useEffect(() => {
    if (text === JSON.stringify(saved.current)) return;
    const t = setTimeout(async () => { try { await save(f); past.current.push(saved.current); saved.current = f; setState("Saved"); } catch (e) { setState((e as Error).message); } }, 700);
    return () => clearTimeout(t); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const last = useRef(f); last.current = f;
  // Leaving within that moment still saves.
  useEffect(() => () => { if (JSON.stringify(last.current) !== JSON.stringify(saved.current)) save(last.current).catch(() => {}); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const undo = async () => { const p = past.current.pop(); if (!p) return; saved.current = p; setF(p); await save(p); setState(past.current.length ? "Undone" : "Back to where you started"); };
  const save = async (f: Me) => {
    const { full_name, role, headline, bio, school, class_year, career, education, stops, fun_facts, open_to, topics, area, linkedin, visibility } = f;
    if (full_name.trim().length < 2) throw new Error("Your name can’t be empty.");
    if (linkedin && !/^https:\/\/([a-z]+\.)?linkedin\.com\//.test(linkedin)) throw new Error("The LinkedIn link should start with https://www.linkedin.com/");
    await api.save({ full_name, role, headline, bio, school, class_year: yr(class_year ?? undefined) ?? null, career: career.filter((c) => c.title || c.org), education: education.filter((c) => c.school), stops: (stops ?? []).filter((s) => s.base).map((s) => ({ base: s.base, from: yr(s.from), to: yr(s.to) })), fun_facts: (fun_facts ?? []).filter(Boolean), open_to, topics, area, linkedin: linkedin || null, visibility });};
  const yr = (n?: number) => (n && n > 1939 && n < 2051 ? n : undefined);
  return <div className="split"><form onSubmit={(e) => e.preventDefault()}>
    <div className="wash" style={{ padding: 20, marginBottom: 28 }}><h3>Fill this in from LinkedIn</h3><p className="small">On LinkedIn, open Settings, then Data privacy, then Get a copy of your data. Choose the .zip they email you. It’s read on your device and never uploaded.</p>
      <div className="row"><label className="btn tiny" style={{ margin: 0 }}>Choose LinkedIn file<input type="file" accept=".zip,.csv" multiple style={{ position: "absolute", width: 1, height: 1, opacity: 0, minHeight: 0, padding: 0 }} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; if (l.length) imp.act(async () => { apply(await readExport(l)); }); }} /></label>
        {api.demo && <button type="button" className="btn tiny" onClick={() => apply(fromCsv(sampleExport))}>Try a sample file</button>}</div>{imp.note}{got && <p className="msg" role="status">{got}</p>}</div>
    {!me.adult_on && <div className="field"><label htmlFor="a-birth">Birth month and year</label><div className="row"><input id="a-birth" type="month" style={{ width: "auto", flex: 1 }} value={birth} onChange={(e) => setBirth(e.target.value)} /><button className="btn" type="button" disabled={busy || !birth} onClick={() => act(async () => { await api.save({ adult_on: adultOn(birth) }); })}>Confirm</button></div>{note}<p className="hint">You’re hidden until this is filled in. We keep only the date you turn 18.</p></div>}
    <div className="field"><label htmlFor="a-name">Full name</label><input id="a-name" required value={f.full_name} onChange={(e) => set("full_name", e.target.value)} /></div>
    <div className="field"><label htmlFor="a-head">What you do, in one line</label><input id="a-head" maxLength={140} value={f.headline ?? ""} onChange={(e) => set("headline", e.target.value)} /></div>
    <div className="two"><div className="field"><label htmlFor="a-school">Last DoDEA school</label><SchoolInput id="a-school" value={f.school ?? ""} onChange={(v) => set("school", v)} /></div><div className="field"><label htmlFor="a-class">Class year</label><input id="a-class" type="number" min={1940} max={2050} value={f.class_year ?? ""} onChange={(e) => set("class_year", +e.target.value || null)} /></div></div>
    <div className="field"><label htmlFor="a-bio">About you</label><textarea id="a-bio" maxLength={1200} value={f.bio ?? ""} onChange={(e) => set("bio", e.target.value)} /></div>
    <List title="Bases you lived on" hint="Only verified members see these." items={stops} set={(v) => set("stops", v)} blank={{ base: "" }} add="Add a base" draw={(s, up, i) => <><select aria-label="Base" value={s.base} onChange={(e) => up({ ...s, base: e.target.value })}><option value="">Choose a base</option><BaseOptions /></select><input aria-label="From year" type="number" placeholder="From" value={s.from ?? ""} onChange={(e) => up({ ...s, from: +e.target.value || undefined })} id={"a-from" + i} /><input aria-label="To year" type="number" placeholder="To" value={s.to ?? ""} onChange={(e) => up({ ...s, to: +e.target.value || undefined })} /></>} cols="minmax(0,2fr) 1fr 1fr auto" />
    <List title="Work" items={f.career} set={(v) => set("career", v)} blank={{ title: "", org: "" }} add="Add a job" draw={(s, up) => <><input aria-label="Job title" placeholder="Title" value={s.title} onChange={(e) => up({ ...s, title: e.target.value })} /><input aria-label="Employer" placeholder="Employer" value={s.org} onChange={(e) => up({ ...s, org: e.target.value })} /></>} cols="1fr 1fr auto" />
    <List title="College, training or service" items={f.education} set={(v) => set("education", v)} blank={{ school: "" }} add="Add a school" draw={(s, up) => <><input aria-label="School or program" placeholder="School or program" value={s.school} onChange={(e) => up({ ...s, school: e.target.value })} /><input aria-label="Degree or trade" placeholder="Degree or trade" value={s.degree ?? ""} onChange={(e) => up({ ...s, degree: e.target.value })} /></>} cols="1fr 1fr auto" />
    <List title="Fun facts" hint="Only verified members see these." items={facts} set={(v) => set("fun_facts", v)} blank="" add="Add a fun fact" draw={(s, up) => <input aria-label="Fun fact" maxLength={140} value={s} onChange={(e) => up(e.target.value)} />} cols="1fr auto" />
    <fieldset className="picks"><legend>I’m open to</legend>{(Object.keys(openName) as OpenTo[]).map((k) => <label key={k} className="pick"><input type="checkbox" checked={f.open_to.includes(k)} onChange={() => set("open_to", flip(f.open_to, k))} />{openName[k]}</label>)}</fieldset>
    <fieldset className="picks"><legend>I can help with</legend>{topicList.map((k) => <label key={k} className="pick"><input type="checkbox" checked={f.topics.includes(k)} onChange={() => set("topics", flip(f.topics, k))} />{k}</label>)}</fieldset>
    <div className="two"><div className="field"><label htmlFor="a-area">Where you live now</label><select id="a-area" value={f.area ?? ""} onChange={(e) => set("area", e.target.value || null)}><option value="">Prefer not to say</option>{areaList.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><p className="hint">State or country only. Adds one to the map.</p></div>
      <div className="field"><label htmlFor="a-li">LinkedIn link</label><input id="a-li" type="url" placeholder="https://www.linkedin.com/in/…" value={f.linkedin ?? ""} onChange={(e) => set("linkedin", e.target.value)} /></div></div>
    <fieldset className="picks" style={{ flexDirection: "column" }}><legend>Who can see my card</legend>{!adult ? <p className="small">Nobody, until you turn 18. When you ask someone for advice they see your first name only.</p> : <>
      <label className="pick"><input type="radio" name="vis" checked={f.visibility === "private"} onChange={() => set("visibility", "private")} />Verified members only</label>
      <label className="pick"><input type="radio" name="vis" checked={f.visibility === "public"} onChange={() => set("visibility", "public")} />Everyone, including Google. Bases, fun facts and where you live stay hidden.</label></>}</fieldset>
    <div className="saved" role="status">{state && <>{state}{!!past.current.length && <button type="button" className="maplink" onClick={undo}>Undo</button>}</>}</div></form>
    <aside className="filters"><style>{`.saved{position:sticky;bottom:12px;min-height:44px;display:flex;align-items:center;gap:6px;padding-left:14px;background:var(--paper);border-top:2px solid var(--violet-ink)}.saved:empty{visibility:hidden}@media(max-width:900px){.saved{bottom:60px}}`}</style><MemberCard m={{ ...f, stops: stops.filter((s) => s.base) }} /></aside></div>;
}
function List<T>({ title, hint, items, set, blank, add, draw, cols }: { title: string; hint?: string; items: T[]; set: (v: T[]) => void; blank: T; add: string; cols: string; draw: (v: T, up: (v: T) => void, i: number) => React.ReactNode }) {
  return <div className="field"><span className="label">{title}</span>{hint && <p className="hint" style={{ margin: "0 0 8px" }}>{hint}</p>}
    {items.map((x, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: cols, gap: 8, marginBottom: 8 }}>{draw(x, (v) => set(items.map((y, j) => (j === i ? v : y))), i)}<button type="button" className="btn tiny" aria-label={`Remove ${title.toLowerCase()} ${i + 1}`} onClick={() => set(items.filter((_, j) => j !== i))}>Remove</button></div>)}
    <button type="button" className="btn tiny" onClick={() => set([...items, structuredClone(blank)])}>{add}</button></div>;
}

const ways: [VerifyMethod, string, string][] = [
  ["dodea_email", "School email", `For current students and staff. We send a code to your ${schoolDomains.join(" or ")} address. Done in a minute.`],
  ["transcript", "Transcript", "Left before 2011? You can download one free from the DoDEA transcript site. Otherwise ask the records center. An unofficial copy is fine."],
  ["diploma", "Diploma", "A clear photo or scan."],
  ["schoolinks", "SchooLinks", "Download your transcript or credential file from SchooLinks and add it here. A direct connection needs SchooLinks and DoDEA to agree to it."],
  ["vouch", "Someone who knew you", "Name two verified members who were there with you. We ask them."],
  ["override" as VerifyMethod, "Moderator code", "For when nothing else works. A moderator makes you a one-time code."],
  ["other", "Something else", "Base evacuated, records lost, name changed, half a year at a school that closed? Tell us. Yearbook pages, report cards and old orders all count."],
];
function Verify({ me }: { me: Me }) {
  const { api } = useApp(), { act, busy, note, done } = useAct(), [way, setWay] = useState<VerifyMethod | "override">("dodea_email"), [email, setEmail] = useState(""), [code, setCode] = useState(""), [sent, setSent] = useState(false), [text, setText] = useState(""), [file, setFile] = useState<File>();
  if (me.verified === "verified") return <div><h2>You’re verified</h2><p>You can see private profiles, search by base, and read what people posted about their schools.</p><Link className="btn main" href="/members">Find people</Link></div>;
  if (me.verified === "pending" && way !== "override") return <div><h2>In review</h2><p>A volunteer moderator will look at what you sent, then delete the file. You’ll get in as soon as they approve it.</p><button className="btn" onClick={() => setWay("override")}>I have a moderator code</button></div>;
  const w = ways.find((x) => x[0] === way)!, needFile = ["transcript", "diploma", "schoolinks"].includes(way);
  return <div style={{ maxWidth: 720 }}><h2>How can you show you were there?</h2>
    <div className="row" style={{ marginBottom: 20 }}>{ways.map(([k, t]) => <button key={k} className={"btn tiny" + (k === way ? " main" : "")} aria-pressed={k === way} onClick={() => setWay(k)}>{t}</button>)}</div>
    <p>{w[2]}{way === "transcript" && <> <a href="https://jst.doded.mil/dodea">Open the transcript site</a></>}</p>
    {way === "override" ? <form onSubmit={(e) => { e.preventDefault(); act(() => api.redeem(code)); }}><div className="field"><label htmlFor="v-over">Code</label><input id="v-over" required autoComplete="off" autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} />{api.demo && <p className="hint">In this preview, DEMO-2468-1357 works once.</p>}</div>{note}<button className="btn main" disabled={busy}>Use code</button></form>
      : way === "dodea_email" ? !sent ? <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.emailCode(email.trim()); setSent(true); return api.demo ? "In this preview no email is sent. The code is 246810." : "Code sent. It works for 15 minutes."; }); }}><div className="field"><label htmlFor="v-email">School email</label><input id="v-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={"you@" + schoolDomains[1]} /></div>{note}<button className="btn main" disabled={busy}>Send code</button></form>
      : <form onSubmit={(e) => { e.preventDefault(); act(() => api.confirmCode(code)); }}><div className="field"><label htmlFor="v-code">6-digit code</label><input id="v-code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /></div>{note}<div className="row"><button className="btn main" disabled={busy}>Confirm</button><button type="button" className="btn" onClick={() => setSent(false)}>Use another address</button></div></form>
      : <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.verify(way as VerifyMethod, text.trim(), file); }); }}>
        <div className="msg"><strong>Before you upload,</strong> cover your Social Security number, DoD ID number, birth date and home address. We need your name, the school and the dates. Files are private and deleted once we decide.</div>
        <div className="field"><label htmlFor="v-file">{needFile ? "File" : "File, if you have one"}</label><input id="v-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.json" required={needFile} onChange={(e) => setFile(e.target.files?.[0])} /></div>
        <div className="field"><label htmlFor="v-text">{way === "vouch" ? "Who are they, and when were you there together?" : needFile ? "Anything we should know?" : "What happened, and what do you have?"}</label><textarea id="v-text" required={!needFile} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></div>{note}<button className="btn main" disabled={busy || !!done}>Send for review</button></form>}</div>;
}

const what = { connect: "wants to connect", mentor: "is asking for advice", speak: "is inviting you to speak" };
function Inbox({ list }: { list: Connection[] }) {
  const [id, setId] = useState<string | null>(null), c = list.find((x) => x.id === id) ?? list[0], { api } = useApp(), { act, busy, note } = useAct(), [t, setT] = useState("");
  useEffect(() => setT(""), [c?.id]);
  if (!c) return <div><h2>No messages yet</h2><p>Find someone who went where you’re going and ask them about it.</p><Link className="btn main" href="/members">Find people</Link></div>;
  return <div className="dir"><ul className="table">{list.map((x) => <li key={x.id} style={{ padding: 0 }}><button onClick={() => setId(x.id)} aria-current={x === c} style={{ all: "unset", cursor: "pointer", display: "block", padding: "14px 12px", width: "100%", boxSizing: "border-box", background: x === c ? "var(--wash)" : undefined }}><strong>{x.name}</strong><div className="small">{x.state === "pending" ? (x.outgoing ? "Waiting for an answer" : "New request") : x.state === "declined" ? "Declined" : x.messages.at(-1)?.body.slice(0, 40)}</div></button></li>)}</ul>
    <section><h2 style={{ fontSize: 24 }}>{c.slug ? <Link href={"/members/" + c.slug}>{c.name}</Link> : c.name} {!c.outgoing && what[c.kind]}</h2>
      {c.minor && <p className="msg">{c.name} is under 18. Keep the conversation here, don’t ask for contact details or photos, and suggest they tell a parent or counselor. Moderators can read this thread.</p>}
      {c.messages.map((m, i) => <div key={i} style={{ maxWidth: "80%", margin: m.mine ? "0 0 12px auto" : "0 auto 12px 0", padding: "12px 16px", borderRadius: 6, background: m.mine ? "var(--violet)" : "var(--wash)", color: m.mine ? "#fff" : undefined }}>{m.body}<div style={{ fontSize: 13, opacity: 0.8 }}>{m.at}</div></div>)}
      {note}{c.state === "pending" ? c.outgoing ? <p className="small">You can write more once they accept.</p> : <div className="row"><button className="btn main" disabled={busy} onClick={() => act(() => api.answer(c.id, true))}>Accept</button><button className="btn" disabled={busy} onClick={() => act(() => api.answer(c.id, false))}>Decline</button></div>
        : c.state === "accepted" && <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.send(c.id, t.trim()); setT(""); }); }}><label htmlFor="i-msg">Reply</label><textarea id="i-msg" required value={t} onChange={(e) => setT(e.target.value)} /><button className="btn main" style={{ marginTop: 10 }} disabled={busy}>Send</button></form>}</section></div>;
}
