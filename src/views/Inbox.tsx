"use client";
import { useEffect, useState } from "react";
import { Link } from "@/lib/nav";
import { useAct, useApp } from "@/lib/store";
import type { Connection } from "@/lib/types";

const what = { connect: "wants to connect", mentor: "is asking for advice", speak: "is inviting you to speak" };
export function Inbox({ list }: { list: Connection[] }) {
  const [id, setId] = useState<string | null>(null), c = list.find((x) => x.id === id) ?? list[0], { api } = useApp(), { act, busy, note } = useAct(), [t, setT] = useState("");
  useEffect(() => setT(""), [c?.id]);
  if (!c) return <div><h2>No messages yet</h2><p>Find someone who went where you’re going and ask them about it.</p><Link className="btn main" href="/members">Find people</Link></div>;
  return <div className="dir"><ul className="table">{list.map((x) => <li key={x.id} style={{ padding: 0 }}><button onClick={() => setId(x.id)} aria-current={x === c} style={{ all: "unset", cursor: "pointer", display: "block", padding: "14px 12px", width: "100%", boxSizing: "border-box", background: x === c ? "var(--wash)" : undefined }}><strong>{x.name}</strong><div className="small">{x.state === "pending" ? (x.outgoing ? "Waiting for an answer" : "New request") : x.state === "declined" ? "Declined" : x.messages.at(-1)?.body.slice(0, 40)}</div></button></li>)}</ul>
    <section><h2 style={{ fontSize: 24 }}>{c.slug ? <Link href={"/members/" + c.slug}>{c.name}</Link> : c.name} {!c.outgoing && what[c.kind]}</h2>
      {c.minor && <p className="msg">{c.name} is under 18. Keep the conversation here, don’t ask for contact details or photos, and suggest they tell a parent or counselor. Moderators can read this thread.</p>}
      {c.messages.map((m, i) => <div key={i} style={{ maxWidth: "80%", margin: m.mine ? "0 0 12px auto" : "0 auto 12px 0", padding: "12px 16px", borderRadius: 6, background: m.mine ? "var(--violet)" : "var(--wash)", color: m.mine ? "#fff" : undefined }}>{m.body}<div style={{ fontSize: 13, opacity: 0.8 }}>{m.at}</div></div>)}
      {note}{c.state === "pending" ? c.outgoing ? <p className="small">You can write more once they accept.</p> : <div className="row"><button className="btn main" disabled={busy} onClick={() => act(() => api.answer(c.id, true))}>Accept</button><button className="btn" disabled={busy} onClick={() => act(() => api.answer(c.id, false))}>Decline</button></div>
        : c.state === "accepted" && <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.send(c.id, t.trim()); setT(""); }); }}><label htmlFor="i-msg">Reply</label><textarea id="i-msg" required value={t} onChange={(e) => setT(e.target.value)} /><button className="btn main" style={{ marginTop: 10 }} disabled={busy}>Send</button></form>}</section></div>;
}
