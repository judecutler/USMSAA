"use client";
import { useEffect, useState } from "react";
import { Link } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { MailPreview } from "@/components/ContactSettings";
import { isAdult } from "@/lib/config";
import { byWay, compose, contactOf, first, whereTo, type Letter, type Person, type Reach, type Thread } from "@/lib/warmth";
import { LogTime } from "./Hours";
import type { Channel, Connection } from "@/lib/types";

const what = { connect: "wants to connect", mentor: "is asking for advice", speak: "is inviting you to speak" };
const none: Thread = { how: null, vias: [] };
export function Inbox({ list }: { list: Connection[] }) {
  const { api, me } = useApp(), x = contactOf(api), [id, setId] = useState<string | null>(null), c = list.find((y) => y.id === id) ?? list[0], { act, busy, note } = useAct(), [t, setT] = useState(""), [sent, setSent] = useState<Letter | null>(null);
  const key = list.map((y) => y.id + y.messages.length).join(), [threads] = useLoad((a) => contactOf(a).threads(list), {} as Record<string, Thread>, [key]);
  const [them] = useLoad(async (a) => (c?.slug ? { who: await a.member(c.slug), reach: await contactOf(a).reach(c.slug) } : null), null as { who: Person | null; reach: Reach | null } | null, [c?.slug]);
  // Emails and texts link to one conversation.
  useEffect(() => { const q = new URLSearchParams(location.search).get("t"); if (q) setId(q); }, []);
  useEffect(() => { setT(""); setSent(null); }, [c?.id]);
  if (!c || !me) return <div><h2>No messages yet</h2><p>Find someone who went where you’re going and ask them about it.</p><Link className="btn main" href="/members">Find people</Link></div>;
  const th = threads[c.id] ?? none, name = first(c.name), young = !isAdult(me.adult_on), anyMinor = c.minor || young, seen = th.vias.filter((v, i) => c.messages[i]?.mine && v !== "waiting").at(-1) as Channel | undefined, via: Channel = them?.reach?.via ?? seen ?? "email";
  const how = (i: number, mine: boolean) => { const v = th.vias[i]; return !v ? "" : v === "waiting" ? ", on its way" : mine ? (v === "site" ? ", on the site" : `, sent ${byWay[v]}`) : `, ${byWay[v]}`; };
  const mute = (h: Thread["how"]) => act(() => x.mute(c.id, h));
  const reply = async () => {
    const body = t.trim(); if (!body) throw new Error("Write something first."); await api.send(c.id, body); await x.deliver(); setT("");
    const who: Person = them?.who ?? { slug: "", full_name: c.name, role: "student", school: null, class_year: null, stops: null, topics: [], area: null };
    if (api.demo && (via === "email" || (via === "sms" && anyMinor))) setSent(compose(me, who, { kind: c.kind, body, minor: young, anyMinor, initial: false, url: location.origin + "/account/inbox", asker: c.outgoing ? "a" : "b" }));
  };
  return <div className="dir"><style>{`.say-it{max-width:min(80%,60ch);margin:0 auto 12px 0;padding:12px 16px;border-radius:6px;background:var(--wash);white-space:pre-wrap;overflow-wrap:anywhere}.say-it.me{margin:0 0 12px auto;background:var(--violet);color:#fff}.say-it small{display:block;font-size:13px;opacity:.85;margin-top:4px}`}</style>
    <ul className="table">{list.map((y) => <li key={y.id} style={{ padding: 0 }}><button onClick={() => setId(y.id)} aria-current={y === c} style={{ border: 0, font: "inherit", color: "inherit", textAlign: "left", cursor: "pointer", display: "block", padding: "14px 12px", width: "100%", background: y === c ? "var(--wash)" : "none" }}><strong>{y.name}</strong><div className="small">{threads[y.id]?.how === "blocked" ? "Blocked" : y.state === "pending" ? (y.outgoing ? "Waiting for an answer" : "New request") : y.state === "declined" ? "Declined" : y.messages.at(-1)?.body.slice(0, 40)}{threads[y.id]?.how === "muted" && ", muted"}</div></button></li>)}</ul>
    <section><h2 style={{ fontSize: 24 }}>{c.slug ? <Link href={"/members/" + c.slug}>{c.name}</Link> : c.name} {!c.outgoing && what[c.kind]}</h2>
      {c.minor && <p className="msg">{c.name} is under 18. Keep the conversation here, don’t ask for contact details or photos, and suggest they tell a parent or counselor. Moderators can read this thread.</p>}
      {young && !c.minor && <p className="msg">Moderators can read this thread. Leave out your last name, address and number, and tell a parent or counselor who you’re talking to.</p>}
      {c.messages.map((m, i) => <div key={i} className={"say-it" + (m.mine ? " me" : "")}>{m.body}<small>{m.at}{how(i, m.mine)}</small></div>)}
      {note}
      {th.how === "blocked" ? <p>You ended this conversation. {name} can’t write to you. <button className="maplink" disabled={busy} onClick={() => mute(null)}>Undo</button></p>
        : c.state === "pending" ? c.outgoing ? <p className="small">You can write more once they accept.</p> : <div className="row"><button className="btn main" disabled={busy} onClick={() => act(async () => { await api.answer(c.id, true); await x.deliver(); })}>Accept</button><button className="btn" disabled={busy} onClick={() => act(() => api.answer(c.id, false))}>Decline</button></div>
        : c.state === "accepted" && <form onSubmit={(e) => { e.preventDefault(); act(reply); }}><label htmlFor="i-msg">Reply</label><textarea id="i-msg" required maxLength={3800} value={t} onChange={(e) => setT(e.target.value)} /><div className="row" style={{ marginTop: 10 }}><button className="btn main" disabled={busy}>Send</button><span className="small">{whereTo(c.name, via, false, anyMinor)}</span></div></form>}
      {c.state === "accepted" && th.how !== "blocked" && <LogTime key={c.id} c={c} name={name} />}
      {sent && <div style={{ marginTop: 24, maxWidth: 610 }}><MailPreview letter={sent} title={`The email ${name} just got`} /></div>}
      {th.how !== "blocked" && c.state !== "declined" && <p className="small" style={{ marginTop: 20 }}>{th.how === "muted" ? "Muted. New messages wait here." : ""} <button className="maplink" style={{ paddingLeft: 0 }} disabled={busy} onClick={() => mute(th.how ? null : "muted")}>{th.how ? "Unmute" : "Mute"}</button><button className="maplink" disabled={busy} onClick={() => mute("blocked")}>Block {name}</button></p>}
    </section></div>;
}
