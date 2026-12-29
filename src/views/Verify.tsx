"use client";
import { useState } from "react";
import { Link } from "@/lib/nav";
import { useAct, useApp } from "@/lib/store";
import { schoolDomains } from "@/lib/config";
import type { Me, VerifyMethod } from "@/lib/types";

const ways: [VerifyMethod, string, string][] = [
  ["dodea_email", "School email", `For current students and staff. We send a code to your ${schoolDomains.join(" or ")} address. Done in a minute.`],
  ["transcript", "Transcript", "Left before 2011? You can download one free from the DoDEA transcript site. Otherwise ask the records center. An unofficial copy is fine."],
  ["diploma", "Diploma", "A clear photo or scan."],
  ["schoolinks", "SchooLinks", "Download your transcript or credential file from SchooLinks and add it here. A direct connection needs SchooLinks and DoDEA to agree to it."],
  ["vouch", "Someone who knew you", "Name two verified members who were there with you. We ask them."],
  ["override" as VerifyMethod, "Moderator code", "For when nothing else works. A moderator makes you a one-time code."],
  ["other", "Something else", "Base evacuated, records lost, name changed, half a year at a school that closed? Tell us. Yearbook pages, report cards and old orders all count."],
];
export function Verify({ me }: { me: Me }) {
  const { api } = useApp(), { act, busy, note, done } = useAct(), [way, setWay] = useState<VerifyMethod | "override">("dodea_email"), [email, setEmail] = useState(""), [code, setCode] = useState(""), [sent, setSent] = useState(false), [text, setText] = useState(""), [file, setFile] = useState<File>();
  if (me.verified === "verified") return <div><h2>You’re verified</h2><p>You can see private profiles, search by base, and read what people posted about their schools.</p><Link className="btn main" href="/members">Find people</Link></div>;
  if (me.verified === "pending" && way !== "override") return <div><h2>In review</h2><p>A volunteer moderator will look at what you sent, then delete the file. You’ll get in as soon as they approve it.</p><button className="btn" onClick={() => setWay("override")}>I have a moderator code</button></div>;
  const w = ways.find((x) => x[0] === way)!, needFile = ["transcript", "diploma", "schoolinks"].includes(way);
  return <div style={{ maxWidth: 720 }}><h2>How can you show you were there?</h2>
    <div className="row" style={{ marginBottom: 20 }}>{ways.map(([k, t]) => <button key={k} className={"btn tiny" + (k === way ? " main" : "")} aria-pressed={k === way} onClick={() => setWay(k)}>{t}</button>)}</div>
    <p>{w[2]}{way === "transcript" && <> <a href="https://jst.doded.mil/dodea">Open the transcript site</a></>}</p>
    {way === "override" ? <form onSubmit={(e) => { e.preventDefault(); act(() => api.redeem(code)); }}><div className="field"><label htmlFor="v-over">Code</label><input id="v-over" required autoComplete="off" autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} />{api.demo && <p className="hint">In this preview, DEMO-2468-1357 works once.</p>}</div>{note}<button className="btn main" disabled={busy}>Use code</button></form>
      : way === "dodea_email" ? !sent ? <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.emailCode(email.trim()); setSent(true); return api.demo ? "In this preview no email is sent. The code is 246810." : "Code sent. It works for 15 minutes."; }); }}><div className="field"><label htmlFor="v-email">School email</label><input id="v-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={"you@" + schoolDomains[1]} /></div>{note}<button className="btn main" disabled={busy}>Send code</button></form>
      : <form onSubmit={(e) => { e.preventDefault(); act(() => api.confirmCode(code)); }}><div className="field"><label htmlFor="v-code">6-digit code</label><input id="v-code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /></div>{note}<div className="row"><button className="btn main" disabled={busy}>Confirm</button><button type="button" className="btn" onClick={() => setSent(false)}>Use another address</button></div></form>
      : <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.verify(way as VerifyMethod, text.trim(), file); }); }}>
        <div className="msg"><strong>Before you upload,</strong> cover your Social Security number, DoD ID number, birth date and home address. We need your name, the school and the dates. Files are private and deleted once we decide.</div>
        <div className="field"><label htmlFor="v-file">{needFile ? "File" : "File, if you have one"}</label><input id="v-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.json" required={needFile} onChange={(e) => setFile(e.target.files?.[0])} /></div>
        <div className="field"><label htmlFor="v-text">{way === "vouch" ? "Who are they, and when were you there together?" : needFile ? "Anything we should know?" : "What happened, and what do you have?"}</label><textarea id="v-text" required={!needFile} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></div>{note}<button className="btn main" disabled={busy || !!done}>Send for review</button></form>}</div>;
}
