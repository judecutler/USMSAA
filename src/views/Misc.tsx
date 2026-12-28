"use client";
import { useState } from "react";
import { useAct, useApp, useLoad } from "@/lib/store";
import { day } from "@/components/ui";
import { org } from "@/lib/config";
import type { QueueItem } from "@/lib/types";

export function NewsPage() {
  const [all] = useLoad((a) => a.news(), []), [src, setSrc] = useState(""), sources = [...new Set(all.map((n) => n.source))];
  return <div className="wrap page"><h1>News</h1><p className="lead">Stories about military kids overseas, from the people reporting them. Every headline goes to the original.</p>
    <div className="row" style={{ margin: "22px 0" }}>{["", ...sources].map((s) => <button key={s} className={"btn tiny" + (src === s ? " main" : "")} aria-pressed={src === s} onClick={() => setSrc(s)}>{s || "All sources"}</button>)}</div>
    <ul className="table">{all.filter((n) => !src || n.source === src).map((n) => <li key={n.url}><h3 style={{ margin: "0 0 4px", fontSize: 21 }}><a href={n.url}>{n.title}</a></h3><div className="small">{n.source}, {day(n.published)}</div></li>)}</ul></div>;
}
export function Safety() {
  return <div className="wrap page" style={{ maxWidth: 820 }}><h1>Privacy and safety</h1><p className="lead">Many of our members are teenagers, and many families are still serving. The site is built around both.</p>
    <h2>If you’re under 18</h2><ul style={{ paddingLeft: 20, listStyle: "disc" }}><li>You need to be 13 or older.</li><li>Your profile isn’t shown to anyone: not in search, not on Google, not to other members.</li><li>Adults can’t start a conversation with you. You choose who to ask, from people who offer advice.</li><li>They see your first name and what you wrote. Moderators can read those conversations.</li></ul>
    <h2 style={{ marginTop: 36 }}>What the public can see</h2><p>If you set your card to “Everyone”: your name, photo, school and class year, work, college, bio, what you’re open to, and your LinkedIn link. Search engines can list it. Turn it off and we ask them to drop it, which can take a few weeks.</p>
    <h2 style={{ marginTop: 36 }}>What only verified members can see</h2><p>The bases you lived on, fun facts, and the state or country you live in. We never ask for a city or a unit. If someone in your household is serving now, leave out anything that says where they’ll be next.</p>
    <h2 style={{ marginTop: 36 }}>Documents you send us</h2><p>They go to a private folder only moderators can open, through links that expire in five minutes. The file is deleted when we approve or decline. Please cover ID numbers first.</p>
    <h2 style={{ marginTop: 36 }}>Who we are</h2><p>{org.long} is independent. DoDEA doesn’t run it, see your data through it, or share your records with us.</p></div>;
}
export function Moderate() {
  const { me, api } = useApp(), [q, loaded] = useLoad((a) => a.queue(), []);
  if (!me?.moderator) return <div className="wrap page"><h1>Moderators only</h1></div>;
  return <div className="wrap page"><h1>Review queue</h1><p className="lead">{loaded ? q.length ? `${q.length} waiting` : "All clear. Nothing is waiting." : "Loading"}</p><div className="table">{q.map((x) => <Item key={x.id} x={x} />)}</div>{api.demo && <p className="sample">Sample submissions.</p>}</div>;
}
const labels: Record<QueueItem["type"], [string, string, string]> = { verification: ["Verification", "Approve", "Decline"], post: ["Post", "Publish", "Reject"], report: ["Scholarship form", "Confirm", "Dismiss"], flag: ["Profile report", "Handled", "Dismiss"] };
function Item({ x }: { x: QueueItem }) {
  const { api } = useApp(), { act, busy, note } = useAct(), [t, yes, no] = labels[x.type];
  return <article><div className="small">{t}</div><h3 style={{ margin: "2px 0 4px" }}>{x.title}</h3><p>{x.detail}</p>{x.link && <p><a href={x.link} target="_blank" rel="noopener noreferrer">{x.type === "verification" ? "Open the file" : "Open the link"}</a></p>}{note}<div className="row"><button className="btn tiny main" disabled={busy} onClick={() => act(() => api.decide(x, true))}>{yes}</button><button className="btn tiny" disabled={busy} onClick={() => act(() => api.decide(x, false))}>{no}</button></div></article>;
}
