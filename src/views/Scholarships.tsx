"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { day, today } from "@/components/ui";
import { bookmarklet, checkForm } from "@/lib/formcheck";
import { fields, overseasText, show, valueOf } from "@/lib/corrections";
import { Fixable, byWhom } from "@/components/Fix";
import type { Level, Overseas as O, Problem, Scholarship } from "@/lib/types";

export const Overseas = ({ v }: { v: O }) => <span className="tag" style={v === "yes" ? { background: "#19694a", color: "#fff", borderColor: "#19694a" } : v === "some" ? { background: "var(--sun)", color: "#1d132b", borderColor: "var(--sun)" } : v === "no" ? { background: "#b02a1c", color: "#fff", borderColor: "#b02a1c" } : undefined}>{overseasText[v]}</span>;
const levels: [Level, string, string][] = [["9", "9", "Freshmen"], ["10", "10", "Sophomores"], ["11", "11", "Juniors"], ["12", "12", "Seniors"], ["college", "College", "Undergrads"], ["grad", "Grad", "Grad school"]];
export function levelText(v: Level[]) {
  if (v.length === 6) return "Anyone in high school, college or grad school";
  const hs = levels.slice(0, 4).filter(([k]) => v.includes(k)), parts = [hs.length === 4 ? "Any high school student" : hs.length ? "High school " + hs.map((x) => x[2].toLowerCase()).join(" and ") : "", v.includes("college") ? "undergraduates" : "", v.includes("grad") ? "graduate students" : ""].filter(Boolean), t = parts.join(", ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
/** Six cells, 9th grade to grad school. Filled means that year can apply. */
export const Levels = ({ v }: { v: Level[] }) => <span className="lv" role="img" aria-label={levelText(v)}>{levels.map(([k, t]) => <i key={k} className={v.includes(k) ? "y" : ""}>{t}</i>)}</span>;
const problems: Record<Problem, string> = { no_apo: "No AA, AE or AP in the state list", states_only: "Rules say 50 states only", zip: "Rejects APO ZIP codes", phone: "Rejects overseas phone numbers", other: "Something else" };
const states = { new: "Being checked", confirmed: "Confirmed", contacted: "We wrote to them", fixed: "Fixed", dismissed: "Closed" };

const Fact = ({ s, field, children }: { s: Scholarship; field: string; children: ReactNode }) => <Fixable kind="scholarship" id={s.id} field={field} value={valueOf(s, field)} label={fields.scholarship[field]}>{children}</Fixable>;
export function Scholarships() {
  const { api, me } = useApp(), [all] = useLoad((a) => a.scholarships(), []), [reports] = useLoad((a) => a.reports(), []), [changes] = useLoad((a) => a.changes(), []), { act, busy, note } = useAct(), [f, setF] = useState({ q: "", over: "", lv: "" as Level | "", past: false }), now = today(), log = changes.filter((c) => c.kind === "scholarship").slice(0, 12);
  const list = all.filter((s) => (!f.lv || s.levels.includes(f.lv)) && (!f.over || s.overseas === f.over || (f.over === "yes" && s.overseas === "some")) && (f.past || !s.deadline || s.deadline >= now) && [s.name, s.who, levelText(s.levels), s.overseas_note].join(" ").toLowerCase().includes(f.q.toLowerCase())).sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
  return <div className="wrap page"><style>{`.sch{display:grid;grid-template-columns:150px minmax(0,1fr) 210px;gap:8px 28px;align-items:start}.sch h3{margin:0 0 4px}.sch p{margin:0 0 4px}.sch .due{font:700 21px/1.2 var(--slab)}.sch>div:last-child{text-align:right}.lvpick{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));margin:8px 0 24px;border:1px solid var(--violet-ink)}.lvpick button{display:grid;gap:2px;padding:14px 12px;border:0;border-left:1px solid var(--line);background:none;color:var(--ink);text-align:left;font:15px var(--sans);cursor:pointer}.lvpick button:first-child{border:0}.lvpick b{font:700 24px/1.1 var(--slab)}.lvpick small{font-size:14px;color:var(--soft)}.lvpick button:hover{background:var(--wash)}.lvpick button[aria-pressed=true]{background:var(--violet);color:#fff}.lvpick button[aria-pressed=true] small{color:#e3d6f7}
@media(max-width:800px){.lvpick{grid-template-columns:repeat(3,minmax(0,1fr))}.lvpick button:nth-child(4){border-left:0}.lvpick button:nth-child(n+4){border-top:1px solid var(--line)}.lvpick b{font-size:20px}.lvpick button{padding:10px}.sch{grid-template-columns:minmax(0,1fr)}.sch>div:last-child{text-align:left}}`}</style>
    <h1>Scholarships and opportunities</h1><div role="group" aria-label="Your year" className="lvpick">{levels.map(([k, t, n]) => { const c = all.filter((s) => s.levels.includes(k) && (!s.deadline || s.deadline >= now)).length; return <button key={k} aria-pressed={f.lv === k} onClick={() => setF({ ...f, lv: f.lv === k ? "" : k })}><b>{t}{+k ? "th" : ""}</b><span>{n}</span><small>{c} open</small></button>; })}</div>
    <div className="row" style={{ margin: "24px 0", alignItems: "end" }}><div style={{ flex: "1 1 260px" }}><label htmlFor="sc-q">Subject or branch</label><input id="sc-q" type="search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="nursing, essay, Navy" /></div>
      <div style={{ flex: "0 1 240px" }}><label htmlFor="sc-o">From overseas</label><select id="sc-o" value={f.over} onChange={(e) => setF({ ...f, over: e.target.value })}><option value="">All</option><option value="yes">Open to overseas students</option><option value="unclear">Rules don’t say</option></select></div>
      <label className="pick"><input type="checkbox" checked={f.past} onChange={(e) => setF({ ...f, past: e.target.checked })} />Show closed for this year</label></div>
    <div className="table">{list.map((s) => { const left = s.deadline ? Math.round((+new Date(s.deadline) - +new Date(now)) / 864e5) : null; return <article key={s.id} className="sch">
      <div>{s.deadline ? <><div className="due"><Fact s={s} field="deadline">{day(s.deadline).replace(/, \d+$/, "")}</Fact></div><div className="small">{left! < 0 ? "Closed. Look again next year" : left === 0 ? "Today" : `${left} day${left === 1 ? "" : "s"} left`}</div></> : <div className="due"><Fact s={s} field="deadline">{s.kind === "search" ? "Any time" : "Rolling"}</Fact></div>}{s.deadline_note && <div className="small">{s.deadline_note}</div>}</div>
      <div><h3><a href={s.url}>{s.name}</a></h3><p style={{ margin: "8px 0" }}><Fact s={s} field="levels"><Levels v={s.levels} /><strong style={{ marginLeft: 10 }}>{levelText(s.levels)}</strong></Fact></p>{s.who && <p><Fact s={s} field="who">{s.who}</Fact></p>}{s.overseas_note && <p className="small">{s.overseas_note}</p>}{s.bot_note && <p className="small">Automatic check: {s.bot_note}</p>}</div>
      <div>{s.amount && <strong><Fact s={s} field="amount">{s.amount}</Fact></strong>}<div style={{ margin: "6px 0" }}><Fact s={s} field="overseas"><Overseas v={s.overseas} /></Fact></div>{s.checked_at && <div className="small">Checked {day(s.checked_at)}</div>}</div></article>; })}{!list.length && <p style={{ padding: "20px 0" }}>Nothing matches. Clear a filter to see more.</p>}</div>
    <p className="small" style={{ marginTop: 12 }}>See a mistake? Tap it and put it right. When three members agree, it changes.{api.demo && " The suggestions and the change below were invented for this preview."}</p>
    <section className="split" style={{ marginTop: 64 }}><div><h2>Forms that shut people out</h2><p>No AE or AP in the address form? Tell us. We confirm it and write to the sponsor.</p><Link className="btn main" href="/scholarships/report">Report a form</Link></div>
      <div><ul className="table">{reports.map((r) => <li key={r.id}><div className="row" style={{ justifyContent: "space-between" }}><strong>{r.name}</strong><span className={"tag" + (r.state === "fixed" ? " on" : "")}>{states[r.state]}</span></div><div>{problems[r.problem]}</div>{r.detail && <div className="small">{r.detail}</div>}</li>)}</ul>{!reports.length && <p>No confirmed reports yet.</p>}{api.demo && <p className="sample">These three reports are invented examples.</p>}</div></section>
    {!!log.length && <section style={{ marginTop: 64 }}><h2 style={{ fontSize: 24 }}>What changed</h2>{note}<ul className="table small">{log.map((c) => <li key={c.id} className="row" style={{ justifyContent: "space-between", padding: "8px 0", minHeight: 44 }}>
      <span style={{ flex: "1 1 260px", textDecoration: c.undone ? "line-through" : undefined }}><b>{c.label}</b>: {fields.scholarship[c.field]} from {show(c.field, c.before)} to {show(c.field, c.after)}, by {byWhom(c)}, {day(c.at)}</span>
      {c.undone ? <span>Undone</span> : me?.moderator && <button className="maplink" disabled={busy} onClick={() => act(() => api.undoChange(c.id))}>Undo<span className="fxs"> the change to {c.label}</span></button>}</li>)}</ul></section>}</div>;
}

export function ReportForm() {
  const { api, me } = useApp(), { act, busy, note, done } = useAct(), [f, setF] = useState({ name: "", url: "", problem: "no_apo" as Problem, detail: "" }), [paste, setPaste] = useState(""), mark = useRef<HTMLAnchorElement>(null);
  const r = paste.trim() ? checkForm(paste) : null;
  useEffect(() => {
    mark.current?.setAttribute("href", bookmarklet(location.origin)); // React refuses javascript: links, so it is set by hand.
    const q = new URLSearchParams(location.search), miss = q.get("missing");
    if (q.get("url")) setF((x) => ({ ...x, url: q.get("url")!, name: q.get("name") ?? "", detail: miss && /^[AEP,]+$/.test(miss) ? `The state list is missing ${miss.replace(/,/g, ", ")}.` : "" }));
  }, []);
  const verdict = r && { ok: "This list takes military addresses. Nothing to report.", blocked: `No ${r.missing.join(", ")} in the list. A military address can’t be entered.`, wording: "The address form may be fine, but this wording could rule you out:", nothing: "No state list or location rule found. Copy the whole drop-down, or the eligibility paragraph." }[r.verdict];
  return <div className="wrap page"><h1>Report a form that won’t take your address</h1><div className="split"><div>
    <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.report(f); setF({ name: "", url: "", problem: "no_apo", detail: "" }); setPaste(""); return "Reported. We’ll check it, then write to the sponsor."; }); }}>
      <div className="field"><label htmlFor="r-name">Scholarship</label><input id="r-name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div className="field"><label htmlFor="r-url">Link</label><input id="r-url" type="url" required pattern="https?://.*" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></div>
      <div className="field"><label htmlFor="r-prob">What’s wrong</label><select id="r-prob" value={f.problem} onChange={(e) => setF({ ...f, problem: e.target.value as Problem })}>{Object.entries(problems).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div className="field"><label htmlFor="r-det">Details</label><textarea id="r-det" maxLength={2000} value={f.detail} onChange={(e) => setF({ ...f, detail: e.target.value })} /></div>{note}
      {me || done ? <button className="btn main" disabled={busy}>Send report</button> : <Link href="/join" className="btn main">Join to report</Link>}</form></div>
    <aside><h2 style={{ fontSize: 24 }}>Not sure? Check it here</h2><div className="field"><label htmlFor="r-paste">Paste the state drop-down or the eligibility rules</label><textarea id="r-paste" value={paste} onChange={(e) => setPaste(e.target.value)} /></div>
      {r && <div className={"msg" + (r.verdict === "blocked" ? " bad" : "")} role="status">{verdict}{r.verdict === "wording" && <ul>{r.phrases.map((p) => <li key={p}>“{p}”</li>)}</ul>}
        {(r.verdict === "blocked" || r.verdict === "wording") && <div style={{ marginTop: 10 }}><button className="btn tiny" onClick={() => setF({ ...f, problem: r.verdict === "blocked" ? "no_apo" : "states_only", detail: r.verdict === "blocked" ? `The state list is missing ${r.missing.join(", ")}.` : `The rules say: “${r.phrases[0]}”` })}>Use this in my report</button></div>}</div>}
      <h2 style={{ fontSize: 24, marginTop: 32 }}>Or check any page in one click</h2><p>Drag this button to your bookmarks bar. When you’re on an application form, click it. It works on pages behind your own sign-in, reads only the state list, and sends nothing unless you choose to report.</p>
      {/* eslint-disable-next-line jsx-a11y/anchor-is-valid */}
      <a ref={mark} className="btn" onClick={(e) => e.preventDefault()} draggable>Does this form take APO?</a></aside></div></div>;
}
