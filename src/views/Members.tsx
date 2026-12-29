"use client";
import { useEffect, useMemo, useState } from "react";
import { useApp, useAct, useLoad } from "@/lib/store";
import { Link } from "@/lib/nav";
import { BaseOptions, Face, MemberCard, Trail, classOf } from "@/components/ui";
import { areaList, areaName } from "@/components/RegionMap";
import { baseById, regionName } from "@/data/bases";
import { isAdult, openName, roleName, topicList } from "@/lib/config";
import type { Kind, Member } from "@/lib/types";

const words = (m: Member) => [m.full_name, m.headline, m.bio, m.school, m.class_year, roleName[m.role], ...m.topics, ...m.career.flatMap((c) => [c.title, c.org]), ...m.education.flatMap((e) => [e.school, e.degree]), ...(m.stops ?? []).map((s) => baseById(s.base)?.name), areaName(m.area)].join(" ").toLowerCase();
export function Members() {
  const { api, me } = useApp(), [all, loaded] = useLoad((a) => a.members(), []);
  const [f, setF] = useState({ q: "", open: "", topic: "", base: "", years: "", region: "", area: "" }), on = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { try { const t = sessionStorage.getItem("topic"); if (t) { sessionStorage.removeItem("topic"); setF((x) => ({ ...x, topic: t })); } } catch { /* no filter */ } }, []);
  const [more, setMore] = useState(false);
  const verified = me?.verified === "verified";
  const list = useMemo(() => all.filter((m) => f.q.toLowerCase().split(/\s+/).every((w) => words(m).includes(w)) && (!f.open || m.open_to.includes(f.open as never)) && (!f.topic || m.topics.includes(f.topic))
    && (!f.base || m.stops?.some((s) => s.base === f.base && (!f.years || ((s.from ?? 0) <= +f.years && (s.to ?? s.from ?? 9999) >= +f.years)))) && (!f.region || m.stops?.some((s) => baseById(s.base)?.region === f.region)) && (!f.area || m.area === f.area)), [all, f]);
  return <div className="wrap page"><style>{`@media(max-width:900px){.fold>div{display:none;margin-top:16px}.fold.open>div{display:block}}`}</style><h1>Members</h1>
    <div className="field" style={{ maxWidth: 680 }}><label htmlFor="m-q">Name, school, class year, job or college</label><input id="m-q" type="search" value={f.q} onChange={on("q")} placeholder="Kinnick 2009, nurse, University of Washington" /></div>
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
      <div className="cards">{list.map((m) => <MemberCard key={m.slug} m={m} />)}</div>
      {loaded && !list.length && <div className="wash" style={{ padding: 24 }}><h3>Nobody matches yet</h3><p>Remove a filter, or invite someone from that base. They’ll show up here once they’re verified.</p></div>}</section></div></div>;
}

const asks: Record<Kind, [string, string]> = { connect: ["Connect", "Say how you know them, or where you overlapped."], mentor: ["Ask for advice", "What do you want to know? One clear question gets the best answers."], speak: ["Invite to speak", "Which school, what date, in person or by video?"] };
export function Profile({ slug, initial = null }: { slug: string; initial?: Member | null }) {
  const { me } = useApp(), [m, loaded] = useLoad((a) => a.member(slug), initial, [slug]);
  const [kind, setKind] = useState<Kind | null>(null), [msg, setMsg] = useState(""), [why, setWhy] = useState<string | null>(null), { act, busy, done, note } = useAct(), { api } = useApp();
  useEffect(() => { setKind(null); setMsg(""); }, [slug]);
  if (!m) return <div className="wrap page"><h1>{loaded ? "This profile isn’t public" : "Loading"}</h1>{loaded && <p>It may be visible to verified members only, or it may not exist. <Link href={me ? "/members" : "/join"}>{me ? "Back to members" : "Join to see more"}</Link></p>}</div>;
  const mine = me?.slug === m.slug, minor = me && !isAdult(me.adult_on), kinds = (minor ? ["mentor"] : ["connect", "mentor", "speak"]).filter((k) => k === "connect" || (k === "mentor" ? m.open_to.includes("mentoring") : m.open_to.includes("speaking"))) as Kind[];
  return <article className="wrap page"><style>{`.who{display:flex;flex-wrap:wrap;gap:24px;align-items:center;margin-bottom:24px}.who h1{margin:0 0 6px;font-size:clamp(30px,4.4vw,46px)}.who p{margin:0;font-size:18px}.prof{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:48px;margin-top:32px}.prof h2{font-size:22px;margin:28px 0 10px}.prof h2:first-child{margin-top:0}.wide{font-size:15px;margin-bottom:4px;padding:20px 22px}@media(max-width:900px){.prof{grid-template-columns:minmax(0,1fr)}}`}</style>
    <header className="who"><Face m={m} big /><div><h1>{m.full_name}</h1><p><strong>{classOf(m)}</strong>{m.area ? ". Lives in " + areaName(m.area) : ""}</p><p>{m.headline}</p></div></header>
    <Trail stops={m.stops} />
    <div className="prof"><div>
      {m.bio && <><h2>About</h2><p>{m.bio}</p></>}
      {!!m.career.length && <><h2>Work</h2><ul className="table">{m.career.map((c, i) => <li key={i} style={{ padding: "12px 0" }}><strong>{c.title}</strong>, {c.org}<div className="small">{[c.from, c.to].filter(Boolean).join(" to ")}</div></li>)}</ul></>}
      {!!m.education.length && <><h2>After DoDEA</h2><ul className="table">{m.education.map((e, i) => <li key={i} style={{ padding: "12px 0" }}><strong>{e.school}</strong><div className="small">{[e.degree, e.year].filter(Boolean).join(", ")}</div></li>)}</ul></>}
      {!!m.fun_facts?.length && <><h2>Fun facts</h2><ul>{m.fun_facts.map((x) => <li key={x}>{x}</li>)}</ul></>}</div>
      <aside>{!!m.topics.length && <><h2>Can help with</h2><div className="tags">{m.topics.map((t) => <span key={t} className="tag">{t}</span>)}</div></>}
        <h2>Get in touch</h2>
        {mine ? <Link href="/account" className="btn">Edit my profile</Link> : me?.verified !== "verified" ? <><p>Verified members can write to {m.full_name.split(" ")[0]}.</p><Link href={me ? "/account/verify" : "/join"} className="btn main">{me ? "Verify my account" : "Join"}</Link></>
          : done ? note : <><div className="row">{kinds.map((k, i) => <button key={k} className={"btn" + (kind === k || (!kind && !i) ? " main" : "")} aria-pressed={kind === k} onClick={() => setKind(k)}>{asks[k][0]}</button>)}{!kinds.length && <p>{m.full_name.split(" ")[0]} isn’t taking requests from students under 18.</p>}</div>
            {kind && <form style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); act(async () => { await api.request(m.slug, kind, msg.trim()); return "Request sent. You’ll see the answer in your account."; }); }}><label htmlFor="p-msg">Your message</label><textarea id="p-msg" required maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} /><p className="hint">{asks[kind][1]}</p>{note}<button className="btn main" style={{ marginTop: 10 }} disabled={busy}>Send request</button></form>}</>}
        {m.linkedin && <p style={{ marginTop: 16 }}><a href={m.linkedin} rel="noopener nofollow">LinkedIn profile</a></p>}
        {me && !mine && !done && <p style={{ marginTop: 20 }}>{why === null ? <button className="btn tiny" onClick={() => setWhy("")}>Report this profile</button> : null}</p>}
        {why !== null && <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.flag(m.slug, why); setWhy(null); return "Reported. A moderator will look at it."; }); }}><label htmlFor="p-why">What’s wrong?</label><textarea id="p-why" required value={why} onChange={(e) => setWhy(e.target.value)} /><button className="btn" style={{ marginTop: 8 }} disabled={busy}>Send report</button></form>}
      </aside></div></article>;
}
