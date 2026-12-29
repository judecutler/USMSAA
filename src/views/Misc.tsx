"use client";
import { useState } from "react";
import { useAct, useApp, useLoad } from "@/lib/store";
import { org } from "@/lib/config";
import type { QueueItem } from "@/lib/types";

export function Safety() {
  return <div className="wrap page" style={{ maxWidth: 820 }}><h1>Privacy and safety</h1><p className="lead">Many of our members are teenagers, and many families are still serving. The site is built around both.</p>
    <h2>If you’re under 18</h2><ul style={{ paddingLeft: 20, listStyle: "disc" }}><li>You need to be 13 or older.</li><li>Your profile isn’t shown to anyone: not in search, not on Google, not to other members.</li><li>Adults can’t start a conversation with you. You choose who to ask, from people who offer advice.</li><li>They see your first name and what you wrote. Moderators can read those conversations.</li><li>Wins from the last five years are listed by school, never by name. Claiming one doesn’t change that until you’re 18.</li></ul>
    <h2 style={{ marginTop: 36 }}>What the public can see</h2><p>If you set your card to “Everyone”: your name, photo, school and class year, work, college, bio, what you’re open to, and your LinkedIn link. Search engines can list it. Turn it off and we ask them to drop it, which can take a few weeks.</p>
    <h2 style={{ marginTop: 36 }}>What only verified members can see</h2><p>The bases you lived on, fun facts, and the state or country you live in. We never ask for a city or a unit. If someone in your household is serving now, leave out anything that says where they’ll be next.</p>
    <h2 style={{ marginTop: 36 }}>Documents you send us</h2><p>They go to a private folder only moderators can open, through links that expire in five minutes. The file is deleted when we approve or decline. Please cover ID numbers first.</p>
    <h2 style={{ marginTop: 36 }}>Messages by email and text</h2><p>When someone writes to you here, we pass it on by email or text, whichever you chose. Replies come back through us, so neither of you sees the other’s address or number. A copy stays on the site. Moderators can read conversations that involve someone under 18, and any that get reported. You can mute or block a conversation at any time.</p>
    <h2 style={{ marginTop: 36 }}>Your name in the archive</h2><p>Older results come from published newspaper stories and can include names. If one is yours and you’d rather it wasn’t here, claim it and ask us to take it off.</p>
    <h2 style={{ marginTop: 36 }}>Leaving</h2><p>Delete your account from the bottom of My card. Your profile, messages, claims and documents go at once.</p>
    <h2 style={{ marginTop: 36 }}>Who we are</h2><p>{org.long} is independent. DoDEA doesn’t run it, see your data through it, or share your records with us.</p></div>;
}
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
