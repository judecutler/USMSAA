"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useGo } from "@/lib/nav";
import { useAct, useApp } from "@/lib/store";
import { SchoolInput } from "@/components/ui";
import { adultOn, isAdult } from "@/lib/config";
import { unfinished } from "@/lib/progress";
import type { Me, Role } from "@/lib/types";

const months = "January February March April May June July August September October November December".split(" ");
const css = `.door{background:var(--violet);color:#fff;margin-bottom:56px;min-height:min(78vh,720px);display:grid;align-items:center}.door .wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,480px);gap:clamp(20px,6vw,88px);align-items:center;width:100%;padding-block:clamp(28px,6vw,72px)}
.door .panel{background:var(--paper);color:var(--ink);padding:clamp(20px,3vw,34px);border-radius:6px}.door .panel .btn:not(.main){border-color:var(--violet-ink);color:var(--violet-ink)}.door .panel .btn:not(.main):hover{background:var(--wash)}.door .panel h2{font-size:27px}.door .lead{margin:0;color:#e3d6f7}
.wide{width:100%}.or{display:flex;align-items:center;gap:12px;margin:18px 0;color:var(--soft);font-size:14px}.or:before,.or:after{content:"";flex:1;border-top:1px solid var(--line)}
.six{position:relative;margin-bottom:14px}.six div{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}.six i{display:grid;place-items:center;height:60px;border:1px solid var(--soft);border-radius:3px;font:700 27px var(--slab)}.six input:focus~div i.at{outline:3px solid var(--sun);outline-offset:1px;border:3px solid var(--ink)}
.six input:not([type=checkbox],[type=radio]){position:absolute;inset:0;width:100%;height:100%;padding:0;border:0;background:none;color:transparent;caret-color:transparent;font-size:27px;letter-spacing:1.5em;outline:0;box-shadow:none}.six input::selection{background:none}
.trio{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;border:0;padding:0;margin:0 0 18px}.trio legend{font-weight:600;font-size:15px;padding:0;margin-bottom:5px}.trio label{position:relative;display:grid;place-items:center;text-align:center;min-height:52px;margin:0;padding:6px;border:1px solid var(--soft);border-radius:3px;cursor:pointer;line-height:1.2}.trio input{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer}
.trio label:has(:checked){background:var(--violet);border-color:var(--violet);color:#fff}.trio label:has(:focus-visible){outline:3px solid var(--sun);outline-offset:2px;box-shadow:0 0 0 2px var(--ink)}
@media(max-width:900px){.door{min-height:0}.door .wrap{grid-template-columns:minmax(0,1fr)}.door h1{margin-bottom:.3em}}`;

/** The one way in. What's inside the panel changes; the page never does. */
export function Door({ children }: { children?: ReactNode }) {
  return <section className="door"><style>{css}</style><div className="wrap"><div>{children ? <><h1>Nearly there</h1><p className="lead">The rest of your profile can wait.</p></> : <><h1>Join or sign in</h1><p className="lead">It’s the same door. No password, just a code by email.</p></>}</div>
    <div className="panel">{children ?? <Enter />}</div></div></section>;
}
export function Join() {
  const { me } = useApp(), go = useGo(), open = !!me && !unfinished(me);
  useEffect(() => { if (open) go(me!.verified === "verified" ? "/account/card" : "/account"); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  return <Door>{me && !open ? <Basics me={me} /> : undefined}</Door>;
}
export const SignIn = Join;

const WAIT = 30, KEEP = 15 * 6e4;
function Enter() {
  const { api } = useApp(), { act, busy, note, error } = useAct(), [email, setEmail] = useState(""), [sent, setSent] = useState(0), [code, setCode] = useState(""), [now, setNow] = useState(0), box = useRef<HTMLInputElement>(null);
  // Phones often reload this tab while someone is reading the code in their mail app.
  useEffect(() => { try { const d = JSON.parse(sessionStorage.getItem("door") ?? "null"); if (d && Date.now() - d.at < KEEP) { setEmail(d.email); setSent(d.at); setNow(Date.now()); } } catch { /* start from the email */ } }, []);
  useEffect(() => { if (!sent) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [sent]);
  const keep = (at: number) => { setSent(at); setNow(Date.now()); try { if (at) sessionStorage.setItem("door", JSON.stringify({ email: email.trim(), at })); else sessionStorage.removeItem("door"); } catch { /* fine without */ } };
  const send = () => act(async () => { await api.start(email.trim()); setCode(""); keep(Date.now()); });
  const type = (v: string) => {
    const c = v.replace(/\D/g, "").slice(0, 6); setCode(c); if (c.length < 6 || busy) return;
    act(async () => { try { await api.finish(email.trim(), c); try { sessionStorage.removeItem("door"); } catch { /* fine */ } } catch (e) { setCode(""); box.current?.focus(); throw e; } });
  };
  const left = Math.max(0, Math.ceil(WAIT - (now - sent) / 1000));
  if (sent) return <div><h2>Type the code</h2><p>We sent it to <strong style={{ overflowWrap: "anywhere" }}>{email.trim()}</strong>. <button type="button" className="maplink" style={{ padding: 0 }} onClick={() => { setCode(""); keep(0); }}>Change address</button></p>
    <div className="six"><input ref={box} autoFocus aria-label="6-digit code" aria-invalid={!!error} inputMode="numeric" autoComplete="one-time-code" value={code} readOnly={busy} onChange={(e) => type(e.target.value)} />
      <div aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i === Math.min(code.length, 5) ? "at" : ""}>{code[i]}</i>)}</div></div>
    {api.demo && <p className="hint" style={{ marginBottom: 12 }}>In this preview no email is sent. The code is 135790.</p>}{note}
    <button type="button" className="btn tiny" disabled={busy || left > 0} onClick={send}>{left ? `Send again in ${left}s` : "Send again"}</button></div>;
  return <form onSubmit={(e) => { e.preventDefault(); send(); }}>
    <div className="field"><label htmlFor="d-email">Email</label><input id="d-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /><p className="hint">{api.demo ? "In this preview, jordan@example.com signs in as a member. Anything else is new." : "Use one you’ll keep. School addresses get switched off."}</p></div>
    {note}<button className="btn main wide" disabled={busy}>Continue</button><div className="or">or</div>
    <div style={{ display: "grid", gap: 10 }}><button type="button" className="btn wide" disabled={busy} onClick={() => act(() => api.oauth("linkedin_oidc"))}>Continue with LinkedIn</button><button type="button" className="btn wide" disabled={busy} onClick={() => act(() => api.oauth("google"))}>Continue with Google</button></div></form>;
}

/** Everything we ask before someone is in. Also shown on the account page to anyone who left before answering. */
export function Basics({ me }: { me: Me }) {
  const { api } = useApp(), { act, busy, note } = useAct();
  const [f, setF] = useState({ full_name: me.full_name === "New member" ? "" : me.full_name, role: me.role, month: "", year: "", school: me.school ?? "", override: "" });
  const on = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  useEffect(() => { try { const j = JSON.parse(sessionStorage.getItem("join") ?? "null"); if (j) setF((x) => ({ ...x, role: (["alum", "student", "educator"].includes(j.role) ? j.role : x.role) as Role, school: x.school || j.school || "" })); } catch { /* start empty */ } }, []);
  let young = false, tooYoung = "";
  if (f.month && /^\d{4}$/.test(f.year)) try { young = !isAdult(adultOn(`${f.year}-${f.month}`)); } catch (e) { tooYoung = (e as Error).message; }
  return <form onSubmit={(e) => { e.preventDefault(); if (!tooYoung) act(async () => { await api.basics({ full_name: f.full_name.trim(), role: f.role, birth: `${f.year}-${f.month}`, school: f.school.trim() || undefined, class_year: me.class_year ?? undefined, override: f.override.trim() || undefined }); try { sessionStorage.removeItem("join"); } catch { /* fine */ } }); }}>
    <h2>Who are you?</h2>
    <fieldset className="trio"><legend>I am</legend>{([["alum", "An alum"], ["student", "A student"], ["educator", "Staff"]] as const).map(([k, t]) => <label key={k}><input type="radio" name="role" checked={f.role === k} onChange={() => setF({ ...f, role: k })} />{t}</label>)}</fieldset>
    <div className="field"><label htmlFor="j-name">Full name</label><input id="j-name" autoFocus={!f.full_name} required minLength={2} maxLength={80} pattern=".*\S.*\S.*" autoComplete="name" value={f.full_name} onChange={on("full_name")} /></div>
    <div className="field"><label htmlFor="j-school">{f.role === "educator" ? "Your school" : "Last DoDEA school"}</label><SchoolInput id="j-school" value={f.school} onChange={(v) => setF((x) => ({ ...x, school: v }))} /></div>
    <div className="two"><div className="field"><label htmlFor="j-month">Birth month</label><select id="j-month" required autoComplete="bday-month" value={f.month} onChange={on("month")}><option value="">Month</option>{months.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}</select></div>
      <div className="field"><label htmlFor="j-year">Birth year</label><input id="j-year" required inputMode="numeric" autoComplete="bday-year" maxLength={4} pattern="(19|20)[0-9]{2}" value={f.year} onChange={on("year")} /></div></div>
    <div role="status">{tooYoung ? <p className="msg bad">{tooYoung}</p> : young && <p className="msg">You’re under 18, so your profile stays hidden from everyone.</p>}</div>
    <details className="field"><summary>I have a moderator’s code</summary><label htmlFor="j-override">Code</label><input id="j-override" autoComplete="off" autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX" value={f.override} onChange={on("override")} /></details>
    {note}<div className="row"><button className="btn main" style={{ flex: 1 }} disabled={busy || !!tooYoung}>Finish</button><button type="button" className="btn" disabled={busy} onClick={() => act(() => api.signOut())}>Sign out</button></div></form>;
}
