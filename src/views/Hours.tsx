"use client";
import { useEffect, useState } from "react";
import { useAct, useApp, useLoad } from "@/lib/store";
import { org } from "@/lib/config";
import { day, today } from "@/components/ui";
import type { Connection, Hours as Entry, Me } from "@/lib/types";
export const span = (m: number) => [Math.floor(m / 60) && `${Math.floor(m / 60)} hr`, m % 60 && `${m % 60} min`].filter(Boolean).join(" ") || "0 min";
const what = { mentor: "Advice to a member", speak: "Speaking at a school" };
export const confirmed = (l: Entry[]) => l.filter((h) => h.mine && h.state === "yes").reduce((a, h) => a + h.minutes, 0);
/** A record someone can print and hand to an employer, a club or a scholarship. */
export function Hours({ me }: { me: Me }) {
  const [list, loaded] = useLoad((a) => a.hours(), []), mine = list.filter((h) => h.mine), yes = mine.filter((h) => h.state === "yes"), wait = mine.filter((h) => h.state === "asked");
  return <section className="hrs"><style>{`.hrs{max-width:720px}.hrs .total{font:700 clamp(40px,6vw,64px)/1.05 var(--slab);margin:0 0 4px}.hrs table{width:100%;border-collapse:collapse;margin:24px 0}.hrs th,.hrs td{text-align:left;padding:10px 12px 10px 0;border-top:1px solid var(--line)}.hrs td:last-child,.hrs th:last-child{text-align:right;padding-right:0}@media print{.demo,.top,.foot,.tabs,.noprint,[role=tablist]{display:none!important}}`}</style>
    <h2>Service hours</h2><p className="total">{span(confirmed(list))}</p><p>{yes.length ? `${me.full_name} helped on ${yes.length} ${yes.length === 1 ? "day" : "days"}. The person they helped confirmed each one.` : loaded ? "Log time from a conversation where someone asked for your help. It counts once they confirm it." : "Loading"}</p>
    {!!yes.length && <table><thead><tr><th>Date</th><th>What</th><th>Time</th></tr></thead><tbody>{yes.map((h) => <tr key={h.id}><td>{day(h.day)}</td><td>{what[h.kind]}</td><td>{span(h.minutes)}</td></tr>)}</tbody></table>}
    {!!wait.length && <p className="noprint">Waiting to be confirmed: {wait.map((h) => `${day(h.day)}, ${span(h.minutes)}`).join("; ")}.</p>}
    {!!yes.length && <button className="btn main noprint" onClick={() => print()}>Print or save as PDF</button>}
    <p className="small" style={{ marginTop: 18 }}>Kept by {org.long}. Names are left out because some members are under 18. Programs set their own rules, so check that yours accepts this.</p></section>;
}
/** Sits under an open conversation: log time if they asked you, or confirm it if you asked them. */
export function LogTime({ c, name }: { c: Connection; name: string }) {
  const { api } = useApp(), [list, , ] = useLoad((a) => a.hours(), [], [c.id]), { act, busy, note } = useAct(), [open, setOpen] = useState(false), [d, setD] = useState(today()), [m, setM] = useState("30"), here = list.filter((h) => h.connection_id === c.id), asks = here.filter((h) => !h.mine && h.state === "asked"), got = confirmed(here), wait = here.filter((h) => h.mine && h.state === "asked"), { refresh } = useApp();
  useEffect(() => { if (!api.demo || !wait.length) return; const t = setTimeout(() => void refresh(), 2700); return () => clearTimeout(t); }, [api, wait.length, refresh]);
  if (c.kind === "connect") return null;
  if (c.outgoing) return asks.length ? <div className="wash" style={{ padding: "16px 20px", margin: "20px 0" }}>{asks.map((h) => <div key={h.id}><p style={{ marginBottom: 10 }}>{name} logged {span(h.minutes)} of helping you on {day(h.day)}. Is that right?</p><div className="row"><button className="btn tiny main" disabled={busy} onClick={() => act(() => api.answerHours(h.id, true))}>Yes</button><button className="btn tiny" disabled={busy} onClick={() => act(() => api.answerHours(h.id, false))}>No</button></div></div>)}{note}</div> : null;
  return <div className="wash" style={{ padding: "16px 20px", margin: "20px 0" }}><div className="row" style={{ justifyContent: "space-between" }}><span><b>Service hours</b>{got ? `: ${span(got)} here` : ""}{wait.length ? `. Waiting for ${name} to confirm ${span(wait.reduce((a, h) => a + h.minutes, 0))}` : ""}</span>{!open && <button className="btn tiny" onClick={() => setOpen(true)}>Log time</button>}</div>
    {open && <form className="row" style={{ alignItems: "end", marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); act(async () => { await api.logHours(c.id, d, +m); setOpen(false); }); }}><div><label htmlFor="h-d">Day</label><input id="h-d" type="date" required max={today()} value={d} onChange={(e) => setD(e.target.value)} /></div><div><label htmlFor="h-m">Time</label><select id="h-m" value={m} onChange={(e) => setM(e.target.value)}>{[15, 30, 45, 60, 90, 120, 180, 240].map((x) => <option key={x} value={x}>{span(x)}</option>)}</select></div><button className="btn main" disabled={busy}>Ask {name} to confirm</button></form>}{note}</div>;
}
