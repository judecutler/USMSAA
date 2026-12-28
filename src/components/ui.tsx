"use client";
import { useState, type ReactNode } from "react";
import { Link, usePath } from "@/lib/nav";
import { useApp } from "@/lib/store";
import { personas, type Persona } from "@/lib/demo";
import { org, openName, roleName } from "@/lib/config";
import { allSchools, baseById, bases, regionName } from "@/data/bases";
import type { Member, Stop } from "@/lib/types";

const links = [["/members", "Members"], ["/scholarships", "Scholarships"], ["/history", "History"], ["/community", "Community"], ["/news", "News"]];
export const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 28 28" aria-hidden="true"><g stroke="var(--violet-ink)" strokeWidth="1.6" strokeLinecap="round"><path d="M14 14 11 27" fill="none" />{[-150, -120, -90, -60, -30, 0, 180].map((a) => { const r = (a * Math.PI) / 180; return <path key={a} d={`M14 13 L${(14 + 9 * Math.cos(r)).toFixed(1)} ${(13 + 9 * Math.sin(r)).toFixed(1)}`} />; })}</g>
    {[-150, -120, -90, -60, -30, 0, 180].map((a) => { const r = (a * Math.PI) / 180; return <circle key={a} cx={(14 + 10 * Math.cos(r)).toFixed(1)} cy={(13 + 10 * Math.sin(r)).toFixed(1)} r="2.2" fill="var(--sun)" stroke="var(--violet-ink)" strokeWidth=".8" />; })}</svg>);

export function Shell({ children }: { children: ReactNode }) {
  const { api, me, persona, become } = useApp(), path = usePath(), [open, setOpen] = useState(false);
  return <>
    {api.demo && <div className="demo"><div className="wrap"><label htmlFor="persona">Preview with invented members. See the site as</label>
      <select id="persona" value={persona} onChange={(e) => become(e.target.value as Persona)}>{Object.entries(personas).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div></div>}
    <header className="top"><div className="wrap">
      <Link href="/" className="brand"><Mark />{org.short}</Link>
      <button className="btn tiny menu" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
      <nav className={open ? "open" : ""} aria-label="Main" onClick={() => setOpen(false)}>
        {links.map(([h, t]) => <Link key={h} href={h} aria-current={path.startsWith(h) ? "page" : undefined}>{t}</Link>)}
        {me?.moderator && <Link href="/moderate" aria-current={path.startsWith("/moderate") ? "page" : undefined}>Review queue</Link>}
        {!me && <Link href="/signin" className="phone">Sign in</Link>}
      </nav>
      {me ? <Link href="/account" className="btn tiny acct">{me.full_name.split(" ")[0]}<span>’s account</span></Link> : <span className="row join"><Link href="/signin" className="btn tiny">Sign in</Link><Link href="/join" className="btn tiny main">Join</Link></span>}
    </div></header>
    <main>{children}</main>
    <footer className="foot"><div className="wrap cols">
      <div><h3>{org.long}</h3><p className="small">An independent group run by alumni. Not part of, endorsed by or paid for by DoDEA (also called DoWEA), the Department of Defense or any military service.</p></div>
      <ul>{links.map(([h, t]) => <li key={h}><Link href={h}>{t}</Link></li>)}</ul>
      <ul><li><Link href="/join">Join</Link></li><li><Link href="/safety">Privacy and safety</Link></li><li><a href="https://jst.doded.mil/dodea">Get your DoDEA transcript</a></li><li><a href="https://aoshs.org/">American Overseas Schools Historical Society</a></li></ul>
    </div></footer></>;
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
  return <><input id={id} list="schools" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Start typing, for example Kinnick" />
    <datalist id="schools">{allSchools.filter((s) => /High|School/.test(s.school)).map((s) => <option key={s.base + s.school} value={s.school.replace(/ \(now.*/, "")}>{baseById(s.base)!.name}</option>)}</datalist></>;
}
export function BaseOptions() {
  return <>{(["americas", "europe", "pacific"] as const).map((r) => <optgroup key={r} label={regionName[r]}>{bases.filter((b) => b.region === r).sort((a, b) => a.name.localeCompare(b.name)).map((b) => <option key={b.id} value={b.id}>{b.name}{b.closed ? " (closed)" : ""}</option>)}</optgroup>)}</>;
}
export function Gate({ what }: { what: string }) {
  const { me } = useApp();
  return <div className="wash" style={{ padding: "28px 24px" }}><h3>{what} is for verified members</h3>
    <p>{me ? me.verified === "pending" ? "Your documents are being reviewed. You'll get in as soon as that's done." : "Verify your DoDEA connection to get in." : "It includes places people have lived, so we check that everyone here went to, or works for, a DoDEA school."}</p>
    {me?.verified !== "pending" && <Link className="btn main" href={me ? "/account" : "/join"}>{me ? "Verify my account" : "Join"}</Link>}</div>;
}
export const day = (d: string) => { const [y, m, x] = d.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, x).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); };
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
