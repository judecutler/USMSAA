"use client";
import { useMemo, useState } from "react";
import { useAct, useApp, useLoad } from "@/lib/store";
import { isAdult, org } from "@/lib/config";
import { contactOf, noContact, render, type Letter } from "@/lib/warmth";
import type { Channel } from "@/lib/types";

const ways: [Channel, string, string][] = [["email", "Email", "Messages come to the address you sign in with. Reply there and it goes back."], ["sms", "Text", "First messages come by email. Once you’ve said yes to someone, they can reach you by text. Never at night."], ["site", "Only on the site", "You’ll see messages when you come by. Most people check about once a month."]];
/** How should people reach you? Tap one and it's saved. */
export function ContactSettings() {
  const { api, me } = useApp(), x = contactOf(api), [c, loaded] = useLoad((a) => a.contact(), noContact), { act, busy, note } = useAct(), [ask, setAsk] = useState(false), [num, setNum] = useState(""), [sent, setSent] = useState(false), [code, setCode] = useState("");
  if (!me || !loaded) return null;
  const adult = isAdult(me.adult_on), on: Channel = ask ? "sms" : c.via, close = () => { setAsk(false); setSent(false); setNum(""); setCode(""); };
  const pick = (v: Channel) => { if (v === "sms" && !c.phone_ok) { setAsk(true); return; } close(); if (v !== c.via) act(() => api.setContact({ via: v })); };
  return <section className="reach" aria-labelledby="reach-h"><style>{`.reach .ways{display:flex;flex-wrap:wrap;gap:10px;border:0;padding:0;margin:0 0 10px}.reach .ways label{margin:0;position:relative}.reach .ways input{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer}.reach .ways label:has(:checked){background:var(--sun);border-color:var(--sun);color:var(--on-sun)}.reach .ways label:has(:focus-visible){outline:3px solid var(--sun);outline-offset:2px;box-shadow:0 0 0 2px var(--ink)}.reach form{margin:14px 0;max-width:420px}.reach form .row{flex-wrap:nowrap}`}</style>
    <h2 id="reach-h" style={{ fontSize: 24 }}>How should people reach you?</h2>
    <fieldset className="ways" aria-label="How people reach you">{ways.filter(([k]) => adult || k !== "sms").map(([k, t]) => <label key={k} className="btn"><input type="radio" name="via" checked={on === k} disabled={busy} onChange={() => pick(k)} />{t}</label>)}</fieldset>
    <p className="small">{ways.find(([k]) => k === on)![2]} Nobody sees your address{adult ? " or number" : ""}.</p>
    {ask && !c.phone_ok && (me.verified !== "verified" ? <p className="msg">Verify your account first, then you can add a number.</p> : !sent
      ? <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.setContact({ phone: num }); setSent(true); }); }}><label htmlFor="c-num">Mobile number</label><div className="row"><input id="c-num" type="tel" autoComplete="tel" required value={num} onChange={(e) => setNum(e.target.value)} placeholder="+1 555 555 0123" /><button className="btn main" disabled={busy}>Text me a code</button></div><p className="hint">Tapping this means {org.short} may text you. Reply STOP any time. Your carrier may charge for texts.</p></form>
      : <form onSubmit={(e) => { e.preventDefault(); act(async () => { await x.confirmPhone(code); close(); return "Texts are on."; }); }}><label htmlFor="c-code">Code sent to {num}</label><div className="row"><input id="c-code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn main" disabled={busy}>Confirm</button></div>{api.demo && <p className="hint">In this preview the code is 864209.</p>}<button type="button" className="maplink" style={{ paddingLeft: 0 }} onClick={() => { setSent(false); setCode(""); }}>Use a different number</button></form>)}
    {c.phone_ok && <p className="small">{c.phone} is confirmed. <button className="maplink" disabled={busy} onClick={() => act(() => api.setContact({ phone: null }))}>Remove it</button></p>}
    {note}
    {adult && <><label className="pick"><input type="checkbox" checked={c.linkedin_ok} disabled={busy} onChange={(e) => { const v = e.target.checked; act(() => api.setContact({ linkedin_ok: v })); }} />People can also write to me on LinkedIn</label>{c.linkedin_ok && !me.linkedin && <p className="hint">Add your LinkedIn link to your card for this to show.</p>}</>}
  </section>;
}

/** The email as the other person gets it. Built by the same function that sends it, so it can't drift. Always on white, as in most mail apps. */
export function MailPreview({ letter, title }: { letter: Letter; title?: string }) {
  const r = useMemo(() => render(letter), [letter]);
  return <figure style={{ margin: 0 }}><figcaption className="label">{title ?? `What lands in ${letter.to}’s inbox`}</figcaption>
    <div style={{ border: "1px solid var(--line)", background: "#fff", color: "#1d132b", colorScheme: "light" }}><div style={{ padding: "12px 24px", borderBottom: "1px solid #d9cfe6", fontSize: 15 }}><div>{letter.from} via {org.short}</div><strong>{r.subject}</strong></div>
      {/* Every value in this markup is escaped in render(). Links stay put: this is a picture of the email. */}
      <div onClickCapture={(e) => e.preventDefault()} dangerouslySetInnerHTML={{ __html: r.html.replace(/<a href="[^"]*"/g, "<a") }} /></div></figure>;
}
