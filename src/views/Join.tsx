"use client";
import { useEffect, useState } from "react";
import { Link, useGo } from "@/lib/nav";
import { useAct, useApp } from "@/lib/store";
import { SchoolInput } from "@/components/ui";
import { adultOn, isAdult } from "@/lib/config";
import type { Role } from "@/lib/types";

const months = "January February March April May June July August September October November December".split(" ");
export function Join() {
  const { api, me } = useApp(), go = useGo(), { act, busy, note } = useAct(), [sent, setSent] = useState("");
  const [f, setF] = useState({ role: "alum" as Role, full_name: "", email: "", month: "", year: "", school: "", class_year: "", override: "" });
  const on = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  useEffect(() => { try { const j = JSON.parse(sessionStorage.getItem("join") ?? "null"); if (j) setF((x) => ({ ...x, role: j.role, school: j.school })); } catch { /* start empty */ } }, []);
  useEffect(() => { if (me) go(me.verified === "verified" ? "/account/card" : "/account"); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [me]);
  let young = false; try { young = !!f.month && f.year.length === 4 && !isAdult(adultOn(`${f.year}-${f.month}`)); } catch { /* the form says so on submit */ }
  if (sent) return <div className="wrap page"><h1>Check your email</h1><p>We sent a sign-in link to {sent}. Open it on this device to finish. If it hasn’t arrived in a few minutes, look in spam.</p><p>Wrong address, or nothing came?</p><button className="btn" onClick={() => setSent("")}>Go back and change it</button></div>;
  return <div className="wrap page split"><div><h1>Join</h1>
    <form onSubmit={(e) => { e.preventDefault(); act(async () => { const r = await api.join({ email: f.email.trim(), full_name: f.full_name.trim(), role: f.role, birth: `${f.year}-${f.month}`, school: f.school || undefined, class_year: +f.class_year || undefined, override: f.override.trim() || undefined }); if (r === "check-email") setSent(f.email); }); }}>
      <fieldset className="picks"><legend>I am</legend>{([["alum", "An alum"], ["student", "A student now"], ["educator", "DoDEA staff"]] as const).map(([k, t]) => <label key={k} className="pick"><input type="radio" name="role" checked={f.role === k} onChange={() => setF({ ...f, role: k })} />{t}</label>)}</fieldset>
      <div className="field"><label htmlFor="j-name">Full name</label><input id="j-name" required minLength={2} maxLength={80} autoComplete="name" value={f.full_name} onChange={on("full_name")} /><p className="hint">If you had a different name at school, you can add it to your bio.</p></div>
      <div className="field"><label htmlFor="j-email">Personal email</label><input id="j-email" type="email" required autoComplete="email" value={f.email} onChange={on("email")} /><p className="hint">School accounts are switched off after you leave, so use one you’ll keep. We’ll send a link, so there’s no password.</p></div>
      <div className="two"><div className="field"><label htmlFor="j-month">Birth month</label><select id="j-month" required value={f.month} onChange={on("month")}><option value="">Month</option>{months.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}</select></div>
        <div className="field"><label htmlFor="j-year">Birth year</label><input id="j-year" required inputMode="numeric" pattern="(19|20)[0-9]{2}" value={f.year} onChange={on("year")} /></div></div>
      {young && <p className="msg">Because you’re under 18, your profile stays hidden from everyone. You can still search, and ask people who offer advice.</p>}
      <div className="two"><div className="field"><label htmlFor="j-school">{f.role === "educator" ? "School" : "Last DoDEA school"}</label><SchoolInput id="j-school" value={f.school} onChange={(v) => setF({ ...f, school: v })} /></div>
        {f.role !== "educator" && <div className="field"><label htmlFor="j-class">Class year</label><input id="j-class" inputMode="numeric" pattern="(19|20)[0-9]{2}" value={f.class_year} onChange={on("class_year")} /><p className="hint">Even if you graduated somewhere else.</p></div>}</div>
      <details className="field"><summary>I have a code from a moderator</summary><label htmlFor="j-override">Code</label><input id="j-override" autoComplete="off" autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX" value={f.override} onChange={on("override")} /></details>
      {note}<button className="btn main" disabled={busy}>Create account</button></form></div>
    <aside><div className="wash" style={{ padding: 24 }}><h2 style={{ fontSize: 24 }}>Or start with LinkedIn</h2><p>Brings in your name, photo and email. You can add your jobs from a LinkedIn file afterwards.</p><button className="btn" onClick={() => act(() => api.oauth("linkedin_oidc"))}>Continue with LinkedIn</button></div>
      <p style={{ marginTop: 24 }}>Already a member? <Link href="/signin">Sign in</Link></p></aside></div>;
}
export function SignIn() {
  const { api, me } = useApp(), go = useGo(), { act, busy, note } = useAct(), [email, setEmail] = useState("");
  useEffect(() => { if (me) go(me.verified === "verified" ? "/account/card" : "/account"); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [me]);
  return <div className="wrap page" style={{ maxWidth: 560 }}><h1>Sign in</h1><form onSubmit={(e) => { e.preventDefault(); act(async () => ((await api.signIn(email.trim())) === "check-email" ? "Check your email for a sign-in link." : undefined)); }}>
    <div className="field"><label htmlFor="s-email">Email</label><input id="s-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>{note}
    <div className="row"><button className="btn main" disabled={busy}>Email me a link</button><button type="button" className="btn" onClick={() => act(() => api.oauth("linkedin_oidc"))}>Use LinkedIn</button></div></form><p style={{ marginTop: 24 }}>New here? <Link href="/join">Join</Link></p></div>;
}
