"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useGo, usePath } from "@/lib/nav";
import { useApp, useLoad } from "@/lib/store";
import { Icon, type IconName } from "./icons";
import { Search } from "./Search";
import { personas, type Persona } from "@/lib/demo";
import { org, openName, roleName } from "@/lib/config";
import { allSchools, baseById, bases, regionName } from "@/data/bases";
import type { Member, Stop } from "@/lib/types";

const links: [string, string, IconName][] = [["/schools", "Schools", "school"], ["/members", "Members", "people"], ["/scholarships", "Scholarships", "award"]];
export const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 28 28" aria-hidden="true"><g stroke="var(--violet-ink)" strokeWidth="1.6" strokeLinecap="round"><path d="M14 14 11 27" fill="none" />{[-150, -120, -90, -60, -30, 0, 180].map((a) => { const r = (a * Math.PI) / 180; return <path key={a} d={`M14 13 L${(14 + 9 * Math.cos(r)).toFixed(1)} ${(13 + 9 * Math.sin(r)).toFixed(1)}`} />; })}</g>
    {[-150, -120, -90, -60, -30, 0, 180].map((a) => { const r = (a * Math.PI) / 180; return <circle key={a} cx={(14 + 10 * Math.cos(r)).toFixed(1)} cy={(13 + 10 * Math.sin(r)).toFixed(1)} r="2.2" fill="var(--sun)" stroke="var(--violet-ink)" strokeWidth=".8" />; })}</svg>);

export function Shell({ children }: { children: ReactNode }) {
  const { api, me, persona, become, refresh } = useApp(), path = usePath(), go = useGo(), [open, setOpen] = useState<"" | "menu" | "me">(""), top = useRef<HTMLElement>(null);
  const [conns] = useLoad(async (a) => (await a.me() ? a.connections() : []), []), waiting = conns.filter((c) => c.state === "pending" && !c.outgoing).length,
    [asks] = useLoad(async (a) => (await a.me() ? a.vouches() : []), []), todo = waiting + asks.filter((v) => !v.outgoing && v.state === "asked").length;
  useEffect(() => setOpen(""), [path]);
  useEffect(() => { const out = (e: PointerEvent) => { if (!top.current?.contains(e.target as Node)) setOpen(""); }, esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(""); }; addEventListener("pointerdown", out); addEventListener("keydown", esc); return () => { removeEventListener("pointerdown", out); removeEventListener("keydown", esc); }; }, []);
  const cur = (h: string) => (h === "/" ? path === "/" : path.startsWith(h) || (h === "/schools" && path.startsWith("/archive"))) ? "page" as const : undefined;
  const mine = <>{([["card", "My card"], ["inbox", waiting ? `Messages (${waiting} new)` : "Messages"], ["hours", "Service hours"], ["verify", me?.verified === "verified" ? "Verified" : "Get verified"]] as const).map(([k, t]) => <Link key={k} href={"/account/" + k}>{t}</Link>)}{me?.moderator && <Link href="/moderate">Review queue</Link>}<button onClick={async () => { await api.signOut(); setOpen(""); await refresh(); go("/"); }}>Sign out</button></>;
  return <>
    {api.demo && <div className="demo"><div className="wrap"><label htmlFor="persona">Preview, invented members. View as</label>
      <select id="persona" value={persona} onChange={(e) => become(e.target.value as Persona)}>{Object.entries(personas).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div></div>}
    <header className="top" ref={top}><div className="wrap">
      <Link href="/" className="brand"><Mark />{org.short}</Link>
      <nav aria-label="Main">{links.map(([h, t]) => <Link key={h} href={h} aria-current={cur(h)}>{t}</Link>)}</nav>
      <Search />
      <div className="acts">{!me && <Link href="/join" className="btn tiny main">Join or sign in</Link>}
        {me && <button className={"ico" + (cur("/account") ? " on" : "")} aria-label={"My profile" + (todo ? `, ${todo} new` : "")} aria-expanded={open === "me"} onClick={() => setOpen(open === "me" ? "" : "me")}><Icon n="user" />{!!todo && <i>{todo}</i>}</button>}
        <button className="ico burger" aria-label="Menu" aria-expanded={open === "menu"} onClick={() => setOpen(open === "menu" ? "" : "menu")}><Icon n={open === "menu" ? "close" : "menu"} /></button></div>
      {open === "me" && me && <div className="drop"><strong>{me.full_name}</strong>{mine}</div>}
      {open === "menu" && <div className="drop"><Link href="/archive">Far East and Euros</Link><Link href="/scholarships/report">Report a scholarship form</Link>{me?.moderator && <Link href="/moderate">Review queue</Link>}<Link href="/privacy">Privacy and accessibility</Link><a href="https://jst.doded.mil/dodea">Get your DoDEA transcript</a>{!me && <Link href="/join">Join or sign in</Link>}</div>}
    </div></header>
    <main>{children}</main>
    <footer className="foot"><div className="wrap cols">
      <div><h3>{org.long}</h3><p className="small">Built and run by E.J. King alumni. Not part of, endorsed by or paid for by DoDEA (also called DoWEA), the Department of Defense or any military service.</p></div>
      <ul>{links.map(([h, t]) => <li key={h}><Link href={h}>{t}</Link></li>)}</ul>
      <ul><li><Link href="/archive">Far East and Euros archive</Link></li><li><Link href="/scholarships/report">Report a scholarship form</Link></li><li><Link href="/privacy">Privacy and accessibility</Link></li><li><a href="https://jst.doded.mil/dodea">Get your DoDEA transcript</a></li></ul>
    </div></footer>
    <nav className="tabs" aria-label="Sections">{([["/", "Home", "home"], ...links] as [string, string, IconName][]).map(([h, t, i]) => <Link key={h} href={h} aria-current={cur(h)}><Icon n={i} />{t}</Link>)}</nav></>;
}

export function Face({ m, big }: { m: Pick<Member, "full_name" | "photo_url">; big?: boolean }) {
  const c = "face" + (big ? " big" : "") + ["", " b", " c"][[...m.full_name].reduce((a, x) => a + x.charCodeAt(0), 0) % 3];
  // eslint-disable-next-line @next/next/no-img-element
  return m.photo_url ? <img className={c} src={m.photo_url} alt="" referrerPolicy="no-referrer" /> : <span className={c} aria-hidden="true">{m.full_name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</span>;
}
export const classOf = (m: Member) => [m.school, m.class_year ? "’" + String(m.class_year).slice(2) : ""].filter(Boolean).join(" ") || roleName[m.role];
export function Trail({ stops }: { stops: Stop[] | null }) {
  return <div className="trail">{!stops ? <p>Bases are visible to verified members.</p> : !stops.length ? <p>No bases added yet.</p> :
    <ol aria-label="Bases lived on">{stops.map((s, i) => <li key={i}>{baseById(s.base)?.name.replace(/ \(.*/, "").replace(/^(MCAS|RAF|NAF|Fort|Camp) (?=\w)/, (x) => x) ?? s.base}<small>{s.from}{s.to ? "–" + String(s.to).slice(2) : s.from ? " on" : ""}</small></li>)}</ol>}</div>;
}
export function MemberCard({ m }: { m: Member }) {
  return <Link href={"/members/" + m.slug} className="card">
    <div className="id"><Face m={m} /><div><h3>{m.full_name}</h3><div className="at">{classOf(m)}</div></div></div>
    <p className="say">{m.headline}</p>
    <div className="tags">{m.open_to.map((o) => <span key={o} className="tag on">{openName[o]}</span>)}{m.visibility === "private" && <span className="tag">Members only</span>}</div>
    <Trail stops={m.stops} /></Link>;
}
export function SchoolInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return <><input id={id} list="schools" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Start typing, for example E.J. King" />
    <datalist id="schools">{allSchools.filter((s) => /High|School/.test(s.school)).map((s) => <option key={s.base + s.school} value={s.school.replace(/ \(now.*/, "")}>{baseById(s.base)!.name}</option>)}</datalist></>;
}
export function BaseOptions() {
  return <>{(["americas", "europe", "pacific"] as const).map((r) => <optgroup key={r} label={regionName[r]}>{bases.filter((b) => b.region === r).sort((a, b) => a.name.localeCompare(b.name)).map((b) => <option key={b.id} value={b.id}>{b.name}{b.closed ? " (closed)" : ""}</option>)}</optgroup>)}</>;
}
export function Gate({ what }: { what: string }) {
  const { me } = useApp();
  return <div className="wash" style={{ padding: "28px 24px" }}><h3>{what} is for verified members</h3>
    <p>{me ? me.verified === "pending" ? "Your documents are being reviewed. You'll get in as soon as that's done." : "Verify your DoDEA connection to get in." : "Everyone inside went to a DoDEA school or works at one."}</p>
    {me?.verified !== "pending" && <Link className="btn main" href={me ? "/account/verify" : "/join"}>{me ? "Verify my account" : "Join"}</Link>}</div>;
}
export const day = (d: string) => { const [y, m, x] = d.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, x).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); };
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
