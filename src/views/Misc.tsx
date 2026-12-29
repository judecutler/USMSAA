"use client";
import { useState } from "react";
import { useAct, useApp, useLoad } from "@/lib/store";
import { org } from "@/lib/config";
import type { QueueItem } from "@/lib/types";

export function Moderate() {
  const { me, api } = useApp(), [q, loaded] = useLoad((a) => a.queue(), []);
  if (!me?.moderator) return <div className="wrap page"><h1>Moderators only</h1></div>;
  return <div className="wrap page"><h1>Review queue</h1><p className="lead">{loaded ? q.length ? `${q.length} waiting` : "All clear. Nothing is waiting." : "Loading"}</p><MakeCode /><div className="table">{q.map((x) => <Item key={x.id} x={x} />)}</div>{api.demo && <p className="sample">Sample submissions.</p>}</div>;
}
const labels: Record<QueueItem["type"], [string, string, string]> = { verification: ["Verification", "Approve", "Decline"], post: ["Post", "Publish", "Reject"], report: ["Scholarship form", "Confirm", "Dismiss"], flag: ["Profile report", "Handled", "Dismiss"], result: ["Archive result", "Add it", "Reject"], claim: ["Claimed win", "It’s theirs", "Not theirs"], fix: ["Correction", "Apply it", "Keep as is"], name: ["New name", "Change it", "Keep the old one"] };
function Item({ x }: { x: QueueItem }) {
  const { api } = useApp(), { act, busy, note } = useAct(), [t, yes, no] = x.id.startsWith("file:") ? ["Results to type up", "Done", "Discard"] : labels[x.type];
  return <article><div className="small">{t}</div><h3 style={{ margin: "2px 0 4px" }}>{x.title}</h3><p>{x.detail}</p>{x.link && <p><a href={x.link} target="_blank" rel="noopener noreferrer">{x.type === "verification" ? "Open the file" : "Open the link"}</a></p>}{note}<div className="row"><button className="btn tiny main" disabled={busy} onClick={() => act(() => api.decide(x, true))}>{yes}</button><button className="btn tiny" disabled={busy} onClick={() => act(() => api.decide(x, false))}>{no}</button></div></article>;
}

/** A one-time way in for someone the normal checks keep turning away. */
function MakeCode() {
  const { api } = useApp(), { act, busy, note } = useAct(), [why, setWhy] = useState(""), [birth, setBirth] = useState(false), [code, setCode] = useState("");
  return <details style={{ marginBottom: 28 }}><summary>Make an override code</summary><form style={{ maxWidth: 560 }} onSubmit={(e) => { e.preventDefault(); act(async () => { setCode(await api.makeOverride(why.trim(), birth)); setWhy(""); setBirth(false); }); }}>
    <div className="field"><label htmlFor="o-why">Who is it for, and how do you know them?</label><input id="o-why" required minLength={3} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Ruth Castellano, Wagner 1987. Showed me her yearbook on a call" /></div>
    <label className="pick" style={{ marginBottom: 12 }}><input type="checkbox" checked={birth} onChange={(e) => setBirth(e.target.checked)} />Also let them re-enter their birth month</label>{note}<button className="btn main" disabled={busy}>Make code</button>
    {code && <div className="msg" role="status"><b style={{ font: "700 26px var(--slab)" }}>{code}</b><br />Works once, for 14 days. It won’t be shown again. <button type="button" className="maplink" onClick={() => navigator.clipboard?.writeText(code).catch(() => {})}>Copy</button></div>}</form></details>;
}
