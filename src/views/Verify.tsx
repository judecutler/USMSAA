"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { isAdult, schoolDomains } from "@/lib/config";
import { schoolFromText } from "@/data/schools";
import type { Me, VerifyMethod, Vouch, Voucher } from "@/lib/types";

const ways: [VerifyMethod, string, string][] = [
  ["vouch", "Someone who knew you", "Pick two members who were there with you. When both say yes, you’re in."],
  ["dodea_email", "School email", `For current students and staff. We send a code to your ${schoolDomains.join(" or ")} address. Done in a minute.`],
  ["transcript", "Transcript", "Left before 2011? You can download one free from the DoDEA transcript site. Otherwise ask the records center. An unofficial copy is fine."],
  ["diploma", "Diploma", "A clear photo or scan."],
  ["schoolinks", "SchooLinks", "Download your transcript or credential file from SchooLinks and add it here. A direct connection needs SchooLinks and DoDEA to agree to it."],
  ["override" as VerifyMethod, "Moderator code", "For when nothing else works. A moderator makes you a one-time code."],
  ["other", "Something else", "Base evacuated, records lost, name changed, half a year at a school that closed? Tell us. Yearbook pages, report cards and old orders all count."],
];
const asList = (l: string[]) => (l.length < 2 ? l[0] : l.slice(0, -1).join(", ") + " and " + l.at(-1));
export function Verify({ me }: { me: Me }) {
  const adult = isAdult(me.adult_on), { api } = useApp(), { act, busy, note, done } = useAct(), [way, setWay] = useState<VerifyMethod | "override">(adult ? "vouch" : "dodea_email"), [email, setEmail] = useState(""), [code, setCode] = useState(""), [sent, setSent] = useState(false), [text, setText] = useState(""), [file, setFile] = useState<File>();
  const [asked, pull] = useAnswers(me), yes = asked.filter((v) => v.state === "yes").map((v) => v.name);
  if (me.verified === "verified") return <div><h2>You’re verified</h2><p>{yes.length > 1 && `${asList(yes)} vouched for you. `}{adult ? "You can see private profiles, search by school, and read what people posted about their schools." : "You can ask people for advice, and read what people posted about their schools."}</p><Link className="btn main" href="/members">Find people</Link></div>;
  if (me.verified === "pending" && way !== "override") return <div style={{ maxWidth: 720 }}><h2>In review</h2><p>A volunteer moderator will look at what you sent, then delete the file.{adult && " Two yeses from people who knew you gets you in sooner."}</p>{adult && <AskPeople me={me} asked={asked} pull={pull} />}<button className="btn" onClick={() => setWay("override")}>I have a moderator code</button></div>;
  const w = ways.find((x) => x[0] === way)!, needFile = ["transcript", "diploma", "schoolinks"].includes(way);
  return <div style={{ maxWidth: 720 }}><h2>How can you show you were there?</h2>
    <div className="row" style={{ marginBottom: 20 }}>{ways.map(([k, t]) => <button key={k} className={"btn tiny" + (k === way ? " main" : "")} aria-pressed={k === way} onClick={() => setWay(k)}>{t}</button>)}</div>
    <p>{way === "vouch" && !adult ? "This one is for adults. Verify with your school email instead, it takes a minute." : w[2]}{way === "transcript" && <> <a href="https://jst.doded.mil/dodea">Open the transcript site</a></>}</p>
    {way === "vouch" ? adult ? <AskPeople me={me} asked={asked} pull={pull} /> : <button className="btn main" onClick={() => setWay("dodea_email")}>Use my school email</button>
      : way === "override" ? <form onSubmit={(e) => { e.preventDefault(); act(() => api.redeem(code)); }}><div className="field"><label htmlFor="v-over">Code</label><input id="v-over" required autoComplete="off" autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} />{api.demo && <p className="hint">In this preview, DEMO-2468-1357 works once.</p>}</div>{note}<button className="btn main" disabled={busy}>Use code</button></form>
      : way === "dodea_email" ? !sent ? <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.emailCode(email.trim()); setSent(true); return api.demo ? "In this preview no email is sent. The code is 246810." : "Code sent. It works for 15 minutes."; }); }}><div className="field"><label htmlFor="v-email">School email</label><input id="v-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={"you@" + schoolDomains[1]} /></div>{note}<button className="btn main" disabled={busy}>Send code</button></form>
      : <form onSubmit={(e) => { e.preventDefault(); act(() => api.confirmCode(code)); }}><div className="field"><label htmlFor="v-code">6-digit code</label><input id="v-code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /></div>{note}<div className="row"><button className="btn main" disabled={busy}>Confirm</button><button type="button" className="btn" onClick={() => setSent(false)}>Use another address</button></div></form>
      : <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.verify(way as VerifyMethod, text.trim(), file); }); }}>
        <div className="msg"><strong>Before you upload,</strong> cover your Social Security number, DoD ID number, birth date and home address. We need your name, the school and the dates. Files are private and deleted once we decide.</div>
        <div className="field"><label htmlFor="v-file">{needFile ? "File" : "File, if you have one"}</label><input id="v-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.json" required={needFile} onChange={(e) => setFile(e.target.files?.[0])} /></div>
        <div className="field"><label htmlFor="v-text">{needFile ? "Anything we should know?" : "What happened, and what do you have?"}</label><textarea id="v-text" required={!needFile} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></div>{note}<button className="btn main" disabled={busy || !!done}>Send for review</button></form>}</div>;
}

/** Your requests, kept fresh while an answer is still out. The second yes lets you in without a reload. */
function useAnswers(me: Me) {
  const { api, tick, refresh } = useApp(), [list, setList] = useState<Vouch[]>([]), seen = useRef(0);
  const pull = useCallback(async () => {
    const l = (await api.vouches()).filter((v) => v.outgoing), yes = l.filter((v) => v.state === "yes").length; setList(l);
    if (yes > seen.current) { seen.current = yes; if (yes > 1 && me.verified !== "verified") { await refresh(); if ((await api.me())?.verified === "verified") scrollTo(0, 0); } }
  }, [api, refresh, me.verified]);
  useEffect(() => { pull().catch(() => {}); }, [pull, tick]);
  const open = me.verified !== "verified" && list.some((v) => v.state === "asked");
  useEffect(() => { if (!open) return; const t = setInterval(() => { if (!document.hidden) pull().catch(() => {}); }, api.demo ? 1000 : 20000); return () => clearInterval(t); }, [open, pull, api]);
  return [list, pull] as const;
}

const at = (v: { school: string | null; class_year: number | null }) => [schoolFromText(v.school ?? "")?.short ?? v.school, v.class_year].filter(Boolean).join(", ") || "DoDEA staff";
const said = { asked: "Waiting", yes: "Said yes", no: "Couldn’t confirm it" };
const css = `.ask .table button{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;min-height:54px;padding:8px 12px;border:0;background:none;color:var(--ink);font:16px var(--sans);text-align:left;cursor:pointer}.ask .table button:hover{background:var(--wash)}.ask .table button:disabled{cursor:default;color:var(--soft)}.ask .table li{padding:0}.ask .table .st{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:54px;padding:8px 12px}.ask .table{margin-bottom:18px}.ask .yes{background:var(--sun);color:var(--on-sun)}
.ask .chip{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border:0;border-radius:99px;background:var(--violet);color:#fff;font:600 16px var(--sans);cursor:pointer}`;
function AskPeople({ me, asked, pull }: { me: Me; asked: Vouch[]; pull: () => Promise<void> }) {
  const { api } = useApp(), { act, busy, note } = useAct(), [q, setQ] = useState(""), [hits, setHits] = useState<Voucher[] | null>(null), [bad, setBad] = useState(""), [picked, setPicked] = useState<Voucher[]>([]), [how, setHow] = useState(""), [more, setMore] = useState(false);
  const letters = q.replace(/[^\p{L}]/gu, "").length, live = asked.filter((v) => v.state !== "no").length;
  useEffect(() => {
    setHits(null); setBad(""); if (letters < 3) return;
    let on = true; const t = setTimeout(() => api.findVouchers(q).then((l) => on && setHits(l), (e) => on && setBad((e as Error).message)), 300);
    return () => { on = false; clearTimeout(t); };
  }, [q, letters, api]);
  const send = () => act(async () => {
    try { for (const p of picked) { await api.askVouch(p.slug, how.trim()); setPicked((l) => l.filter((x) => x.slug !== p.slug)); } setHow(""); setMore(false); } finally { await pull(); }
  });
  return <div className="ask" style={{ marginBottom: 24 }}><style>{css}</style>
    {!!asked.length && <><ul className="table" aria-live="polite">{asked.map((v) => <li key={v.id}><div className="st"><span><strong>{v.name}</strong><br /><span className="small">{at(v)}</span></span><span className={"tag" + (v.state === "yes" ? " yes" : "")}>{said[v.state]}</span></div></li>)}</ul>{api.demo && <p className="sample">In this preview, the sample members answer yes by themselves.</p>}</>}
    {live >= 2 && !more ? asked.length < 5 && <button type="button" className="btn tiny" onClick={() => setMore(true)}>Ask someone else too</button>
      : <form onSubmit={(e) => { e.preventDefault(); if (picked.length) send(); }}>
        {!!picked.length && <div className="tags" style={{ marginBottom: 14 }}>{picked.map((p) => <button key={p.slug} type="button" className="chip" aria-label={"Take off " + p.full_name} onClick={() => setPicked(picked.filter((x) => x !== p))}>{p.full_name}<span aria-hidden="true">×</span></button>)}</div>}
        {picked.length < 2 && <div className="field"><label htmlFor="v-who">{picked.length ? "And one more" : "Who was there with you?"}</label><input id="v-who" type="search" autoComplete="off" placeholder="A name, or a school like E.J. King" value={q} onChange={(e) => setQ(e.target.value)} />
          <div role="status">{bad ? <p className="msg bad">{bad}</p> : hits && !hits.length && <p className="hint">Nobody by that name yet. Some members only show up when you type their full first and last name.</p>}</div>
          {!!hits?.length && <ul className="table" style={{ margin: "8px 0 0" }}>{hits.filter((h) => !picked.some((p) => p.slug === h.slug)).map((h) => { const had = asked.some((v) => v.slug === h.slug); return <li key={h.slug}><button type="button" disabled={had} onClick={() => { setPicked([...picked, h]); setQ(""); }}><span><strong>{h.full_name}</strong><br /><span className="small">{at(h)}</span></span>{had && <span className="small">Asked</span>}</button></li>; })}</ul>}</div>}
        {!!picked.length && <div className="field"><label htmlFor="v-how">How do you know {picked.length > 1 ? "them" : picked[0].full_name.split(" ")[0]}?</label><input id="v-how" required minLength={3} maxLength={200} placeholder={`Same homeroom at ${schoolFromText(me.school ?? "")?.short ?? "E.J. King MHS"}`} value={how} onChange={(e) => setHow(e.target.value)} /></div>}
        {note}{!!picked.length && <button className="btn main" disabled={busy}>Ask {asList(picked.map((p) => p.full_name.split(" ")[0]))}</button>}</form>}</div>;
}

/** For the person being asked. Shows nothing when nobody is waiting on them. */
export function VouchRequests() {
  const [list] = useLoad((a) => a.vouches(), []), { api } = useApp(), [skipped, setSkipped] = useState<string[]>([]);
  useEffect(() => { try { setSkipped(JSON.parse(localStorage.getItem("vouch-skipped") ?? "[]")); } catch { /* ask again */ } }, []);
  // "I don't remember" sends nothing, so to the person asking it looks the same as no answer yet.
  const skip = (id: string) => { const l = [...skipped, id]; setSkipped(l); try { localStorage.setItem("vouch-skipped", JSON.stringify(l)); } catch { /* it comes back next visit */ } };
  const open = list.filter((v) => !v.outgoing && v.state === "asked" && !skipped.includes(v.id));
  return open.length ? <div className="table" style={{ marginBottom: 28 }}>{open.map((v) => <Request key={v.id} v={v} skip={() => skip(v.id)} />)}{api.demo && <p className="sample" style={{ margin: "8px 0 0" }}>An invented person.</p>}</div> : null;
}
function Request({ v, skip }: { v: Vouch; skip: () => void }) {
  const { api } = useApp(), { act, busy, note } = useAct(), [say, setSay] = useState<boolean | null>(null), school = schoolFromText(v.school ?? "")?.short ?? v.school, first = v.name.split(" ")[0];
  // An answer can't be taken back once it's sent, so it waits a few seconds for Undo.
  useEffect(() => { if (say === null) return; const t = setTimeout(() => act(() => api.answerVouch(v.id, say)).then(() => setSay(null)), 5000); return () => clearTimeout(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [say]);
  // Leaving the page inside those seconds still sends it.
  const due = useRef<boolean | null>(null); due.current = busy ? null : say;
  useEffect(() => () => { if (due.current !== null) api.answerVouch(v.id, due.current).catch(() => {}); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return <article><h3 style={{ marginBottom: 4 }}>Did you know {v.name}{school && ` at ${school}`}{v.class_year && ` around ${v.class_year}`}?</h3><p>“{v.note}”</p>{note}
    {say !== null ? <div className="row" role="status"><span>{say ? `Telling us you knew ${first}` : `Telling us you didn’t know ${first}`}</span>{!busy && <button type="button" className="maplink" onClick={() => setSay(null)}>Undo</button>}</div>
      : <div className="row"><button type="button" className="btn tiny main" onClick={() => setSay(true)}>Yes</button><button type="button" className="btn tiny" onClick={() => setSay(false)}>No</button><button type="button" className="btn tiny" onClick={skip}>I don’t remember</button></div>}</article>;
}
