"use client";
import { useEffect, useState } from "react";
import { Link, useGo } from "@/lib/nav";
import { useApp, useLoad } from "@/lib/store";
import { Dandelion } from "@/components/Dandelion";
import { HeatMap } from "@/components/RegionMap";
import { MemberCard, SchoolInput, day, today } from "@/components/ui";
import { famous } from "@/data/history";
import { topicList } from "@/lib/config";
import type { Role } from "@/lib/types";
import { Marquee } from "@/components/Marquee";
import { NewsImage } from "@/components/NewsImage";
import { Levels } from "./Scholarships";

// The first line changes with who is reading. Tapping "I am" jumps to that person's line.
const lines: { role: Role; h: string; p: string }[] = [
  { role: "alum", h: "Find the people you moved away from.", p: "For everyone who went to a school on a base: DoDEA, DoDDS or DDESS, open or closed, last June or 1950." },
  { role: "student", h: "Ask someone who left your base and made it work.", p: "Alumni who know what an APO box is will answer your questions about college, first jobs and moving back." },
  { role: "alum", h: "Your school closed. Your class didn’t.", p: "Heidelberg, Clark, Yongsan, Bitburg. Look up who was there when you were, and what they’re doing now." },
  { role: "student", h: "Win the scholarships that take your address.", p: "We check which ones accept AE and AP, and show who can apply, from freshman year to grad school." },
  { role: "educator", h: "Bring one of your own back for graduation.", p: "Find alumni who’ve said they’ll speak at a school, in person or on a screen." },
];

export function Home() {
  const go = useGo(), { me, api } = useApp(), [role, setRole] = useState<Role>("alum"), [school, setSchool] = useState("");
  const [members] = useLoad((a) => a.members(), []), [news] = useLoad((a) => a.news(), []), [sch] = useLoad((a) => a.scholarships(), []);
  const soon = sch.filter((s) => s.deadline && s.deadline >= today() && s.overseas === "yes").slice().sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 3);
  const [at, setAt] = useState(0), [hold, setHold] = useState(false), [still, setStill] = useState(false), line = lines[at];
  useEffect(() => { try { setStill(localStorage.getItem("still") === "1"); } catch { /* moves until paused */ } }, []);
  const pause = <button className="pause" onClick={() => { setStill(!still); try { localStorage.setItem("still", still ? "0" : "1"); } catch { /* this visit only */ } }}>{still ? "Play motion" : "Pause motion"}</button>;
  useEffect(() => { if (hold || still || matchMedia("(prefers-reduced-motion:reduce)").matches) return; const t = setInterval(() => setAt((x) => (x + 1) % lines.length), 6500); return () => clearInterval(t); }, [hold, still]);
  const iAm = (r: Role) => { setRole(r); setHold(true); setAt(lines.findIndex((l) => l.role === r)); };
  const [lead, ...rest] = news.filter((n) => !/\b(schedule|scoreboard|results)\b/i.test(n.title)).slice(0, 7), stars = famous.slice(0, 3);
  return <div className={still ? "still" : ""}>
    <style>{`.hero{overflow:hidden}.hero .wrap{display:grid;grid-template-columns:minmax(0,46fr) minmax(0,54fr);gap:24px;align-items:center;padding-block:clamp(28px,4vw,52px)}
.hero h1,.hero .h1{font:700 clamp(32px,4.4vw,50px)/1.12 var(--slab);letter-spacing:-.015em;text-wrap:balance;margin:0 0 .4em;max-width:none}.says{display:grid;align-items:end}.says>div{grid-area:1/1;opacity:0;visibility:hidden;transition:opacity .5s,visibility .5s}.says>.on{opacity:1;visibility:visible}.hero form{background:#fff;color:#1d132b;padding:22px;border-radius:6px;max-width:470px;color-scheme:light;--paper:#fff;--ink:#1d132b;--soft:#5b4f6d;--violet-ink:#43207c}.hero .picks{gap:0 18px;margin-bottom:10px}.hero form .btn{width:100%}
.dandy{margin:0}.dandy svg{overflow:visible;width:100%}.dandy g{cursor:pointer}.dandy figcaption{text-align:right;font-size:15px;color:#e3d6f7;min-height:1.6em}.dandy figcaption strong{color:#fff}
.drift{animation:drift 9s ease-in-out infinite alternate}@keyframes drift{from{transform:translate(-7px,5px)}to{transform:translate(9px,-8px)}}
.reel{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:clamp(24px,5vw,64px)}.reel h3{font-size:clamp(24px,3vw,34px)}.reel li a{color:var(--ink);text-decoration:none;font-weight:600}.reel li a:hover{text-decoration:underline}
.reel .pic{display:grid;grid-template-columns:150px minmax(0,1fr);gap:18px;align-items:start}@media(max-width:520px){.reel .pic{grid-template-columns:104px minmax(0,1fr)}}.stars{display:grid;grid-template-columns:1.35fr 1fr 1fr;gap:clamp(20px,3vw,44px)}.stars h3{font-size:24px;margin-bottom:4px}.stars article:first-child h3{font-size:clamp(30px,4vw,46px)}.stars .sch{font-weight:600;color:var(--sun);margin:0 0 10px}.stars p{margin-bottom:6px}
.still .drift,.still .mq>div{animation-play-state:paused}.pause{min-height:44px;padding:0 4px;border:0;background:none;color:inherit;font:600 15px var(--sans);text-decoration:underline;text-underline-offset:3px;cursor:pointer}.hero .pause{color:#e3d6f7}.dandy-by{display:flex;flex-direction:column;align-items:flex-end}.dandy-by .dandy{width:100%}@media(prefers-reduced-motion:reduce){.pause{display:none}}
.photo{width:100%;height:100%;min-height:260px;object-fit:cover;border-radius:4px}
@media(max-width:900px){.hero .wrap,.reel,.stars{grid-template-columns:minmax(0,1fr)}.hero .dandy{max-width:460px;margin:auto}}`}</style>
    <section className="hero violet"><div className="wrap">
      <div onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)}>
        {/* Every line is laid out in the same cell, so the page never jumps when the words change. */}
        <div className="says">{lines.map((l, i) => <div key={l.h} className={i === at ? "on" : ""} aria-hidden={i !== at}>{i === 0 ? <h1>{l.h}</h1> : <p className="h1">{l.h}</p>}<p className="lead">{l.p}</p></div>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); try { sessionStorage.setItem("join", JSON.stringify({ role, school })); } catch { /* the join page just starts empty */ } go("/join"); }}>
          <fieldset className="picks"><legend>I am</legend>{([["alum", "An alum"], ["student", "A student now"], ["educator", "DoDEA staff"]] as const).map(([k, t]) => <label key={k} className="pick"><input type="radio" name="hero-role" checked={role === k} onChange={() => iAm(k)} />{t}</label>)}</fieldset>
          <div className="field"><label htmlFor="hero-school">{role === "educator" ? "Your school" : "Your last DoDEA school"}</label><SchoolInput id="hero-school" value={school} onChange={setSchool} /></div>
          <button className="btn main">{me ? "Go to my account" : "Join free"}</button></form></div>
      <div className="dandy-by"><Dandelion />{pause}</div></div></section>

    <section className="band"><div className="wrap"><div className="head"><h2>Where we ended up</h2><Link href={me ? "/account/card" : "/join"}>Add yourself</Link></div><HeatMap /><Marquee />{pause}</div></section>

    <section className="band wash"><div className="wrap"><div className="head"><h2>Ask someone who has done it</h2><Link href="/members">See all members</Link></div>
      <div className="tags" style={{ marginBottom: 24 }}>{topicList.slice(0, 8).map((t) => <Link key={t} className="tag" style={{ padding: "9px 14px", textDecoration: "none", background: "var(--paper)" }} href="/members" onClick={() => { try { sessionStorage.setItem("topic", t); } catch { /* opens unfiltered */ } }}>{t}</Link>)}</div>
      <div className="cards">{members.filter((m) => m.open_to.includes("mentoring")).slice(0, 3).map((m) => <MemberCard key={m.slug} m={m} />)}</div>
      {api.demo && <p className="sample" style={{ marginTop: 14 }}>These are sample members, not real people.</p>}</div></section>

    {lead && <section className="band"><div className="wrap"><div className="head"><h2>In the news</h2></div>
      <div className="reel"><article><NewsImage story={lead} lead /><p className="small" style={{ margin: "12px 0 6px" }}>{day(lead.published)}</p><h3><a href={lead.url}>{lead.title}</a></h3></article>
        <ul className="table">{rest.slice(0, 5).map((n, i) => <li key={n.url} style={{ padding: "14px 0" }} className={i < 2 ? "pic" : ""}>{i < 2 && <NewsImage story={n} />}<div><a href={n.url}>{n.title}</a><div className="small">{n.source}, {day(n.published)}</div></div></li>)}</ul></div></div></section>}

    <section className="band violet"><div className="wrap"><div className="head"><h2>They sat in the same classrooms</h2><Link href="/schools">Find your school</Link></div>
      <div className="stars">{stars.map((s) => <article key={s.name}><h3>{s.name}</h3><p className="sch"><Link href={"/schools/" + s.base}>{s.school}</Link>, {s.place}{s.years ? ". " + s.years : ""}</p><p>{s.role}</p><p className="small" style={{ color: "#d8c8f0" }}>{s.known}. <a href={s.src}>{s.srcName}</a></p></article>)}</div></div></section>

    <section className="band"><div className="wrap split"><div><h2>Scholarships that will take your address</h2>
      <p>Plenty of “national” scholarships have a form with 50 states and no AE or AP. These three take overseas students and close soonest.</p>
      <div className="row"><Link href="/scholarships" className="btn main">Browse scholarships</Link></div></div>
      <ul className="table">{soon.map((s) => <li key={s.id}><h3 style={{ marginBottom: 2 }}><a href={s.url}>{s.name}</a></h3><div className="row" style={{ justifyContent: "space-between" }}><span>{s.amount}. Due {day(s.deadline!)}</span><Levels v={s.levels} /></div></li>)}</ul></div></section>

    <section className="band wash"><div className="wrap split" style={{ alignItems: "center" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="photo" src={process.env.NEXT_PUBLIC_FIELD_PHOTO ?? "/field.jpg"} alt="A double rainbow over a DoDEA football field, with the team in a huddle" />
      <div><h2>The things only we would remember</h2><p>The overnight bus. The commissary bagger who knew everyone. Who took gold at Far East in 2004, and at what.</p><div className="row"><Link href="/archive" className="btn main">Far East and Euros</Link><Link href="/schools" className="btn">Open your school</Link></div></div></div></section>
  </div>;
}
