"use client";
import { useState } from "react";
import { Link, useGo } from "@/lib/nav";
import { useApp, useLoad } from "@/lib/store";
import { Dandelion } from "@/components/Dandelion";
import { RegionMap } from "@/components/RegionMap";
import { MemberCard, SchoolInput, day, today } from "@/components/ui";
import { famous } from "@/data/history";
import { topicList } from "@/lib/config";
import type { Role } from "@/lib/types";
import { Overseas } from "./Scholarships";

export function Home() {
  const go = useGo(), { me, api } = useApp(), [role, setRole] = useState<Role>("alum"), [school, setSchool] = useState("");
  const [members] = useLoad((a) => a.members(), []), [news] = useLoad((a) => a.news(), []), [sch] = useLoad((a) => a.scholarships(), []);
  const soon = sch.filter((s) => s.deadline && s.deadline >= today() && s.overseas === "yes").slice().sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 3);
  const [lead, ...rest] = news.slice(0, 7), stars = famous.slice(0, 3);
  return <>
    <style>{`.hero{overflow:hidden}.hero .wrap{display:grid;grid-template-columns:minmax(0,46fr) minmax(0,54fr);gap:24px;align-items:center;padding-block:clamp(28px,4vw,52px)}
.hero h1{margin-bottom:.4em}.hero form{background:#fff;color:#1d132b;padding:22px;border-radius:6px;max-width:470px;color-scheme:light;--paper:#fff;--ink:#1d132b;--soft:#5b4f6d;--violet-ink:#43207c}.hero .picks{gap:0 18px;margin-bottom:10px}.hero form .btn{width:100%}
.dandy{margin:0}.dandy svg{overflow:visible;width:100%}.dandy g{cursor:pointer}.dandy figcaption{text-align:right;font-size:15px;color:#e3d6f7;min-height:1.6em}.dandy figcaption strong{color:#fff}
.drift{animation:drift 9s ease-in-out infinite alternate}@keyframes drift{from{transform:translate(-7px,5px)}to{transform:translate(9px,-8px)}}
.map .panels{display:flex;gap:14px;margin:18px 0 0}.map figure{margin:0;background:var(--wash)}.map figcaption{display:flex;justify-content:space-between;align-items:center;padding:4px 6px 0 14px}.map svg{width:100%}
.zoom,.link{background:none;border:0;color:var(--violet-ink);font:600 14px var(--sans);cursor:pointer;min-height:44px;padding:0 8px;text-decoration:underline;text-underline-offset:3px}.link{min-height:0;padding:0;font-weight:400}
.land{fill:light-dark(#fff,#3a2a52);stroke:light-dark(#b9a6d6,#5e477f);stroke-width:.6}.lines{fill:none;stroke:light-dark(#cfc1e4,#54407a);stroke-width:.7}.box{fill:var(--wash);stroke:var(--line)}
.live{fill:light-dark(#43207ccc,#a47cebcc);stroke:var(--wash);stroke-width:1;cursor:pointer}.live.on{fill:var(--sun);stroke:var(--ink)}
.dot{fill:var(--sun);stroke:var(--ink);stroke-width:1;vector-effect:non-scaling-stroke;cursor:pointer}.dot.closed{fill:none}.dot.on{fill:var(--violet-ink)}
.map circle:focus-visible{outline:none;stroke:var(--ink);stroke-width:3}
.readout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) auto;gap:12px 32px;align-items:center;background:var(--violet);color:#fff;padding:18px 22px;margin-bottom:12px;min-height:150px}.readout p{margin:0}.readout h3{font-size:24px;margin:0 0 4px}.readout .btn{border-color:#fff;color:#fff}.readout .btn:hover{background:#ffffff22}
.bars{list-style:none;margin:0;padding:0;font-size:14.5px;grid-column:2/-1}.bars li{display:grid;grid-template-columns:110px minmax(0,1fr) ;position:relative;align-items:center;gap:8px}.bars i{height:11px;background:var(--sun);display:inline-block}.bars li{display:flex}.bars span{width:110px;flex:none}.bars b{font-weight:600}
.reel{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:clamp(24px,5vw,64px)}.reel h3{font-size:clamp(24px,3vw,34px)}.reel li a{color:var(--ink);text-decoration:none;font-weight:600}.reel li a:hover{text-decoration:underline}
.stars{display:grid;grid-template-columns:1.35fr 1fr 1fr;gap:clamp(20px,3vw,44px)}.stars h3{font-size:24px;margin-bottom:4px}.stars article:first-child h3{font-size:clamp(30px,4vw,46px)}.stars .sch{font-weight:600;color:var(--sun);margin:0 0 10px}.stars p{margin-bottom:6px}
.photo{width:100%;height:100%;min-height:260px;object-fit:cover;border-radius:4px}
@media(max-width:900px){.hero .wrap,.reel,.stars{grid-template-columns:minmax(0,1fr)}.map .panels{flex-direction:column}.readout{grid-template-columns:minmax(0,1fr)}.bars{grid-column:auto}.hero .dandy{max-width:460px;margin:auto}}`}</style>
    <section className="hero violet"><div className="wrap">
      <div><h1>Find the people you moved away from.</h1>
        <p className="lead">For everyone who went to a school on a base: DoDEA, DoDDS or DDESS, open or closed, last June or 1950.</p>
        <form onSubmit={(e) => { e.preventDefault(); try { sessionStorage.setItem("join", JSON.stringify({ role, school })); } catch { /* the join page just starts empty */ } go("/join"); }}>
          <fieldset className="picks"><legend>I am</legend>{([["alum", "An alum"], ["student", "A student now"], ["educator", "DoDEA staff"]] as const).map(([k, t]) => <label key={k} className="pick"><input type="radio" name="hero-role" checked={role === k} onChange={() => setRole(k)} />{t}</label>)}</fieldset>
          <div className="field"><label htmlFor="hero-school">{role === "educator" ? "Your school" : "Your last DoDEA school"}</label><SchoolInput id="hero-school" value={school} onChange={setSchool} /></div>
          <button className="btn main">{me ? "Go to my account" : "Join free"}</button></form></div>
      <Dandelion /></div></section>

    <section className="band"><div className="wrap"><div className="head"><h2>Where we ended up</h2><p className="lead">There’s no public record of this, so we’re making one. Add yourself.</p></div><RegionMap /></div></section>

    <section className="band wash"><div className="wrap"><div className="head"><h2>Ask someone who has done it</h2><Link href="/members">See all members</Link></div>
      <div className="tags" style={{ marginBottom: 24 }}>{topicList.slice(0, 8).map((t) => <Link key={t} className="tag" style={{ padding: "9px 14px", textDecoration: "none", background: "var(--paper)" }} href="/members" onClick={() => { try { sessionStorage.setItem("topic", t); } catch { /* opens unfiltered */ } }}>{t}</Link>)}</div>
      <div className="cards">{members.filter((m) => m.open_to.includes("mentoring")).slice(0, 3).map((m) => <MemberCard key={m.slug} m={m} />)}</div>
      {api.demo && <p className="sample" style={{ marginTop: 14 }}>These are sample members, not real people.</p>}</div></section>

    {lead && <section className="band"><div className="wrap"><div className="head"><h2>In the news</h2><Link href="/news">All news</Link></div>
      <div className="reel"><article><p className="small">{lead.source}, {day(lead.published)}</p><h3><a href={lead.url}>{lead.title}</a></h3></article>
        <ul className="table">{rest.slice(0, 5).map((n) => <li key={n.url} style={{ padding: "12px 0" }}><a href={n.url}>{n.title}</a><div className="small">{n.source}, {day(n.published)}</div></li>)}</ul></div></div></section>}

    <section className="band violet"><div className="wrap"><div className="head"><h2>They sat in the same classrooms</h2><Link href="/history">Alumni, timeline and school histories</Link></div>
      <div className="stars">{stars.map((s) => <article key={s.name}><h3>{s.name}</h3><p className="sch">{s.school}, {s.place}{s.years ? ". " + s.years : ""}</p><p>{s.role}</p><p className="small" style={{ color: "#d8c8f0" }}>{s.known}. <a href={s.src}>{s.srcName}</a></p></article>)}</div></div></section>

    <section className="band"><div className="wrap split"><div><h2>Scholarships that will take your address</h2>
      <p>Plenty of “national” scholarships have a form with 50 states and no AE or AP. We list what overseas students can win, and keep a record of the forms that shut them out.</p>
      <div className="row"><Link href="/scholarships" className="btn main">Browse scholarships</Link><Link href="/scholarships/report" className="btn">Report a form</Link></div></div>
      <ul className="table">{soon.map((s) => <li key={s.id}><h3 style={{ marginBottom: 2 }}><a href={s.url}>{s.name}</a></h3><div className="row" style={{ justifyContent: "space-between" }}><span>{s.amount}. Due {day(s.deadline!)}</span><Overseas v={s.overseas} /></div></li>)}</ul></div></section>

    <section className="band wash"><div className="wrap split" style={{ alignItems: "center" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="photo" src={process.env.NEXT_PUBLIC_FIELD_PHOTO ?? "/field.jpg"} alt="A double rainbow over a DoDEA football field, with the team in a huddle" />
      <div><h2>The things only we would remember</h2><p>Far East and Euros titles. The overnight bus. The commissary bagger who knew everyone. Reunions for schools that aren’t there anymore. Post them by base, and only verified members can read them.</p><Link href="/community" className="btn">Open the community boards</Link></div></div></section>
  </>;
}
