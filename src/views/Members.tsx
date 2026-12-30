"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp, useAct, useLoad } from "@/lib/store";
import { Link } from "@/lib/nav";
import { BaseOptions, Face, Trail, classOf } from "@/components/ui";
import { areaList, areaName } from "@/components/RegionMap";
import { baseById, regionName } from "@/data/bases";
import { schoolFromText } from "@/data/schools";
import { bookFor, useBooks } from "@/lib/yearbooks";
import { isAdult, openName, roleName, topicList } from "@/lib/config";
import { MailPreview } from "@/components/ContactSettings";
import { MemberHonors, useResults } from "@/components/Records";
import { Letters } from "@/components/Letters";
import { compose, contactOf, first, intro, ties, warmth, whereTo, type Reach } from "@/lib/warmth";
import { claimants, type ArchiveRow } from "@/lib/archive";
import type { Kind, Me, Member } from "@/lib/types";

const words = (m: Member) => [m.full_name, m.headline, m.bio, m.school, m.class_year, roleName[m.role], ...m.topics, ...m.career.flatMap((c) => [c.title, c.org]), ...m.education.flatMap((e) => [e.school, e.degree]), ...(m.stops ?? []).map((s) => baseById(s.base)?.name), areaName(m.area)].join(" ").toLowerCase();
export function Members() {
  const { api, me } = useApp(), [all, loaded] = useLoad((a) => a.members(), []);
  const [f, setF] = useState({ q: "", open: "", topic: "", base: "", years: "", region: "", area: "" }), on = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { try { const t = sessionStorage.getItem("topic"); if (t) { sessionStorage.removeItem("topic"); setF((x) => ({ ...x, topic: t })); } const a = sessionStorage.getItem("area"); if (a) { sessionStorage.removeItem("area"); setF((x) => ({ ...x, area: a })); } } catch { /* no filter */ } }, []);
  const [more, setMore] = useState(false);
  const verified = me?.verified === "verified";
  const [won] = useLoad(async (a) => (verified ? (await a.results()).filter((r) => claimants(r).length) : []), [] as ArchiveRow[], [verified]);
  // The people you share the most with come first. Everyone else keeps the usual order.
  const near = useMemo(() => new Map(verified ? all.filter((m) => m.slug !== me.slug).map((m) => [m.slug, ties(me, m, { results: won })]) : []), [all, won, me, verified]);
  const list = useMemo(() => all.filter((m) => f.q.toLowerCase().split(/\s+/).every((w) => words(m).includes(w)) && (!f.open || m.open_to.includes(f.open as never)) && (!f.topic || m.topics.includes(f.topic))
    && (!f.base || m.stops?.some((s) => s.base === f.base && (!f.years || ((s.from ?? 0) <= +f.years && (s.to ?? s.from ?? 9999) >= +f.years)))) && (!f.region || m.stops?.some((s) => baseById(s.base)?.region === f.region)) && (!f.area || m.area === f.area)).sort((a, b) => warmth(near.get(b.slug) ?? []) - warmth(near.get(a.slug) ?? [])), [all, f, near]);
  return <div className="wrap page"><style>{`@media(max-width:900px){.fold>div{display:none;margin-top:16px}.fold.open>div{display:block}}`}</style><h1>Members</h1>
    <div className="field" style={{ maxWidth: 680 }}><label htmlFor="m-q">Name, school, class year, job or college</label><input id="m-q" type="search" value={f.q} onChange={on("q")} placeholder="E.J. King 2009, nurse, University of Washington" /></div>
    <div className="dir"><aside className={"filters fold" + (more ? " open" : "")}><button className="btn tiny only-phone" aria-expanded={more} onClick={() => setMore(!more)}>Filters</button><div>
      <div className="field"><label htmlFor="m-open">Open to</label><select id="m-open" value={f.open} onChange={on("open")}><option value="">Anything</option>{Object.entries(openName).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div className="field"><label htmlFor="m-topic">Can help with</label><select id="m-topic" value={f.topic} onChange={on("topic")}><option value="">Any topic</option>{topicList.map((t) => <option key={t}>{t}</option>)}</select></div>
      {verified ? <><div className="field"><label htmlFor="m-base">Was stationed at</label><select id="m-base" value={f.base} onChange={on("base")}><option value="">Any base</option><BaseOptions /></select></div>
        {f.base && <div className="field"><label htmlFor="m-years">In the year</label><input id="m-years" inputMode="numeric" value={f.years} onChange={on("years")} placeholder="2006" /></div>}
        <div className="field"><label htmlFor="m-region">Region</label><select id="m-region" value={f.region} onChange={on("region")}><option value="">Any region</option>{Object.entries(regionName).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="field"><label htmlFor="m-area">Lives in</label><select id="m-area" value={f.area} onChange={on("area")}><option value="">Anywhere</option>{areaList.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div></>
        : <p className="small">You’re seeing public profiles. <Link href={me ? "/account/verify" : "/join"}>{me ? "Verify your account" : "Join and verify"}</Link> to see everyone, and to search by base and year.</p>}
      {api.demo && <p className="sample">Sample members, not real people.</p>}
    </div></aside><section aria-live="polite"><p>{loaded ? `${list.length} ${list.length === 1 ? "member" : "members"}` : "Loading"}</p>
      <div className="cards">{list.map((m) => <Card key={m.slug} m={m} won={won} tie={near.get(m.slug)?.[0]?.text} />)}</div>
      {loaded && !list.length && <div className="wash" style={{ padding: 24 }}><h3>Nobody matches yet</h3><p>Remove a filter, or invite someone from that base. They’ll show up here once they’re verified.</p></div>}</section></div></div>;
}

/** The shared member card, plus the one strongest thing you have in common. */
function Card({ m, tie, won }: { m: Member; tie?: string; won: ArchiveRow[] }) {
  return <Link href={"/members/" + m.slug} className="card"><div className="id"><Face m={m} /><div><h3>{m.full_name}</h3><div className="at">{classOf(m)}</div></div></div>
    <p className="say">{m.headline}{tie && <strong style={{ display: "block", marginTop: 6, fontSize: 15, color: "var(--violet-ink)" }}>{tie}</strong>}</p>
    <div className="tags">{m.open_to.map((o) => <span key={o} className="tag on">{openName[o]}</span>)}{m.visibility === "private" && <span className="tag">Members only</span>}</div>{!!m.sports?.length && <div style={{ padding: "0 18px 12px" }}><Letters m={m} results={won} tight /></div>}<Trail stops={m.stops} /></Link>;
}

const tone: Record<Kind, string> = { connect: "Connect", mentor: "Ask for advice", speak: "Invite to speak" };
const more: Record<Kind, string> = { connect: "", mentor: "Add your question. One clear question gets the best answers.", speak: "Add the school and the date you have in mind." };
function Write({ me, m }: { me: Me; m: Member }) {
  const { api } = useApp(), x = contactOf(api), name = first(m.full_name), minor = !isAdult(me.adult_on), { act, busy, done, note } = useAct();
  const [conns, ready] = useLoad((a) => a.connections(), [], [m.slug]), [reach, known] = useLoad((a) => contactOf(a).reach(m.slug), null as Reach | null, [m.slug]);
  const [won, counted] = useLoad(async (a) => (await a.results()).filter((r) => claimants(r).some((p) => p.slug === me.slug || p.slug === m.slug)), [] as ArchiveRow[], [m.slug]);
  const kinds = (["mentor", "connect", "speak"] as const).filter((k) => (k === "mentor" ? m.open_to.includes("mentoring") : !minor && (k === "connect" || m.open_to.includes("speaking"))));
  const [kind, setKind] = useState<Kind>(minor ? "mentor" : "connect"), [after, setAfter] = useState(""), topic = kind === "mentor" ? after : "";
  const shared = useMemo(() => ties(me, m, { results: won, after: topic ? [topic] : [] }), [me, m, won, topic]);
  const { opening } = useMemo(() => intro(me, m, shared, kind, { minor, after: topic }), [me, m, shared, kind, minor, topic]);
  // The opening follows the tone until it's edited. After that only an untouched opening is swapped, so nothing typed is lost.
  const [text, setText] = useState(""), was = useRef("");
  useEffect(() => { if (!counted) return; const old = was.current; was.current = opening; setText((t) => (!t || !old ? opening : t.startsWith(old) ? opening + t.slice(old.length) : t)); }, [opening, counted]);
  const [copied, setCopied] = useState(""), box = useRef<HTMLTextAreaElement>(null), thread = conns.find((c) => c.slug === m.slug);
  if (done) return <>{note}<Link className="btn" href="/account/inbox">Open messages</Link></>;
  if (!ready || !known) return <p>Loading</p>;
  if (thread) return <><p>{thread.state === "pending" ? thread.outgoing ? `You’ve already written to ${name}. You’ll hear when they answer.` : `${name} has written to you.` : `You and ${name} already have a conversation.`}</p><Link className="btn main" href="/account/inbox">Open messages</Link></>;
  if (!kinds.length) return <p>{name} isn’t taking requests from students under 18.</p>;
  if (!reach) return <p>{name} can’t be reached right now.</p>;
  const letter = compose(me, m, { kind, body: text.trim(), results: won, minor, anyMinor: minor, initial: true, url: (typeof location === "undefined" ? "" : location.origin) + "/account/inbox" });
  return <div className="split"><form onSubmit={(e) => { e.preventDefault(); act(async () => {
      if (!text.trim()) throw new Error("Write something first."); if (more[kind] && text.trim() === opening.trim()) throw new Error(more[kind]);
      await api.request(m.slug, kind, text.trim()); await x.deliver(); return `Sent. ${whereTo(m.full_name, reach.via, true)}`; }); }}>
    {!!shared.length && <ul className="ties" aria-label={`What you and ${name} share`}>{shared.slice(0, 4).map((t) => <li key={t.text}>{t.text}</li>)}</ul>}
    {kinds.length > 1 && <div className="row" role="group" aria-label="What you’re writing about" style={{ marginBottom: 14 }}>{kinds.map((k) => <button key={k} type="button" className={"btn tiny" + (kind === k ? " main" : "")} aria-pressed={kind === k} onClick={() => setKind(k)}>{tone[k]}</button>)}</div>}
    {kind === "mentor" && !!m.topics.length && <div className="row" role="group" aria-label="Ask about" style={{ marginBottom: 14 }}>{m.topics.map((t) => <button key={t} type="button" className={"tag pickable" + (after === t ? " on" : "")} aria-pressed={after === t} onClick={() => setAfter(after === t ? "" : t)}>{t}</button>)}</div>}
    <label htmlFor="p-msg">Your message</label><textarea id="p-msg" ref={box} required maxLength={2000} rows={8} value={text} onChange={(e) => setText(e.target.value)} />
    {more[kind] && <p className="hint">{more[kind]}</p>}{minor && <p className="hint">{name} sees your first name only. Moderators can read this. Leave out your last name, address and number.</p>}{note}
    <div className="row" style={{ marginTop: 12 }}><button className="btn main" disabled={busy}>Send to {name}</button>
      {!minor && reach.linkedin && <a className="btn" href={reach.linkedin} target="_blank" rel="noopener nofollow" onClick={() => { const no = () => { box.current?.select(); setCopied("Couldn’t copy. The message is selected, so copy it yourself."); }; try { navigator.clipboard.writeText(text.trim()).then(() => setCopied(`Copied. Paste it into your note to ${name}.`), no); } catch { no(); } }}>Copy and open LinkedIn</a>}</div>
    <p className="small" role="status" style={{ marginTop: 10 }}>{copied || whereTo(m.full_name, reach.via, true)}</p></form>
    {reach.via !== "site" && <MailPreview letter={letter} />}</div>;
}
export function Profile({ slug, initial = null }: { slug: string; initial?: Member | null }) {
  const { me, api } = useApp(), [m, loaded] = useLoad((a) => a.member(slug), initial, [slug]), [why, setWhy] = useState<string | null>(null), { act, busy, done, note } = useAct(), touch = useRef<HTMLElement>(null);
  const [rows] = useResults(); useBooks(); useEffect(() => setWhy(null), [slug]);
  if (!m) return <div className="wrap page"><h1>{loaded ? "This profile isn’t public" : "Loading"}</h1>{loaded && <p>It may be visible to verified members only, or it may not exist. <Link href={me ? "/members" : "/join"}>{me ? "Back to members" : "Join to see more"}</Link></p>}</div>;
  const mine = me?.slug === m.slug, minor = !!me && !isAdult(me.adult_on), name = first(m.full_name), book = bookFor(schoolFromText(m.school ?? "")?.id, m.class_year ?? null);
  return <article className="wrap page"><style>{`.who{display:flex;flex-wrap:wrap;gap:24px;align-items:center;margin-bottom:24px}.who h1{margin:0 0 6px;font-size:clamp(30px,4.4vw,46px)}.who p{margin:0;font-size:18px}.who>div{flex:1 1 260px}.prof{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:48px;margin-top:32px}.prof h2{font-size:22px;margin:28px 0 10px}.prof h2:first-child{margin-top:0}.wide{font-size:15px;margin-bottom:4px;padding:20px 22px}
.touch{margin-top:48px;padding-top:32px;border-top:1px solid var(--line);scroll-margin-top:80px}.touch h2{font-size:28px}.ties{background:var(--sun);color:var(--on-sun);padding:14px 18px;margin-bottom:18px;font-weight:600}.ties li{padding:3px 0}.pickable{min-height:44px;padding:0 14px;background:none;color:var(--ink);font:15px var(--sans);cursor:pointer}@media(max-width:900px){.prof{grid-template-columns:minmax(0,1fr)}}`}</style>
    <header className="who"><Face m={m} big /><div><h1>{m.full_name}</h1><p><strong>{classOf(m)}</strong>{m.area ? ". Lives in " + areaName(m.area) : ""}{book && <>. <a href={book.url} target="_blank" rel="noopener">{book.year} yearbook</a></>}</p><p>{m.headline}</p></div>{!mine && <button className="btn main" onClick={() => { touch.current?.scrollIntoView({ block: "start" }); touch.current?.focus({ preventScroll: true }); }}>Write to {name}</button>}</header>
    <div style={{ marginBottom: 20 }}><Letters m={m} results={rows} /></div><Trail stops={m.stops} />
    <div className="prof"><div>
      {m.bio && <><h2>About</h2><p>{m.bio}</p></>}
      {!!m.career.length && <><h2>Work</h2><ul className="table">{m.career.map((c, i) => <li key={i} style={{ padding: "12px 0" }}><strong>{c.title}</strong>, {c.org}<div className="small">{[c.from, c.to].filter(Boolean).join(" to ")}</div></li>)}</ul></>}
      {!!m.education.length && <><h2>After DoDEA</h2><ul className="table">{m.education.map((e, i) => <li key={i} style={{ padding: "12px 0" }}><strong>{e.school}</strong><div className="small">{[e.degree, e.year].filter(Boolean).join(", ")}</div></li>)}</ul></>}
      <MemberHonors slug={m.slug} /></div>
      <aside>{!!m.topics.length && <><h2>Can help with</h2><div className="tags">{m.topics.map((t) => <span key={t} className="tag">{t}</span>)}</div></>}
        {!!m.fun_facts?.length && <><h2>Fun facts</h2><ul>{m.fun_facts.map((x) => <li key={x}>{x}</li>)}</ul></>}
        {m.linkedin && !minor && <p style={{ marginTop: 16 }}><a href={m.linkedin} rel="noopener nofollow">LinkedIn profile</a></p>}
        {mine && <p style={{ marginTop: 20 }}><Link href="/account" className="btn">Edit my profile</Link></p>}
        {me && !mine && <div style={{ marginTop: 20 }}>{note}{why === null ? !done && <button className="btn tiny" onClick={() => setWhy("")}>Report this profile</button>
          : <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.flag(m.slug, why); setWhy(null); return "Reported. A moderator will look at it."; }); }}><label htmlFor="p-why">What’s wrong?</label><textarea id="p-why" required value={why} onChange={(e) => setWhy(e.target.value)} /><button className="btn" style={{ marginTop: 8 }} disabled={busy}>Send report</button></form>}</div>}
      </aside></div>
    {!mine && <section className="touch" ref={touch} tabIndex={-1} aria-label={`Write to ${name}`}><h2>Write to {name}</h2>
      {me?.verified === "verified" ? <Write key={me.slug + m.slug} me={me} m={m} /> : <><p>Verified members can write to {name}.</p><Link href={me ? "/account/verify" : "/join"} className="btn main">{me ? "Verify my account" : "Join"}</Link></>}</section>}</article>;
}
