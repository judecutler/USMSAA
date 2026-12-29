"use client";
// A dandelion clock at the top of the profile. Each seed is one real step; it opens when that step is done.
import { useEffect, useRef, useState } from "react";
import { useGo } from "@/lib/nav";
import { useLoad } from "@/lib/store";
import { contactChosen, nextStep, steps, type Step } from "@/lib/progress";
import type { Contact, Me } from "@/lib/types";

const css = `.clock{display:grid;grid-template-columns:132px minmax(0,1fr);gap:4px 24px;align-items:center;background:var(--violet);color:#fff;padding:18px 24px;margin-bottom:28px;border-radius:4px}
.clock svg{width:132px;overflow:visible}.clock p{margin:0;color:#e3d6f7}.clock .got{color:var(--sun);font-weight:600}
.clock button{display:block;border:0;background:none;padding:6px 0;min-height:44px;text-align:left;color:#fff;font:700 clamp(20px,2.6vw,27px)/1.4 var(--slab);text-decoration:underline;text-decoration-color:var(--sun);text-decoration-thickness:3px;text-underline-offset:6px;cursor:pointer}.clock button:hover{color:var(--sun)}
.clock .seed .tuft{opacity:0;transform:scale(.2)}.clock .seed.open .tuft{opacity:1;transform:none}.clock .seed .tuft{transform-box:fill-box;transform-origin:center}
.clock .seed.new .tuft{animation:puff .7s cubic-bezier(.2,1.6,.4,1)}.clock .sway{transform-origin:66px 66px;animation:sway 1.1s ease-out}
@keyframes puff{from{opacity:0;transform:scale(.1)}}@keyframes sway{20%{transform:rotate(5deg)}50%{transform:rotate(-3deg)}75%{transform:rotate(1.5deg)}}
.whole{display:flex;align-items:center;gap:10px;color:var(--soft);margin:0 0 24px}.whole svg{width:34px;overflow:visible;flex:none}
@media(max-width:520px){.clock{grid-template-columns:84px minmax(0,1fr);gap:2px 16px;padding:14px 16px}.clock svg{width:84px}}`;

function Clock({ list, fresh, ink = "#fff" }: { list: Step[]; fresh: string; ink?: string }) {
  const f = (n: number) => n.toFixed(1), done = list.filter((s) => s.done).length;
  return <svg viewBox="0 0 132 150" role="img" aria-label={`${done} of ${list.length} steps done`}>
    <path d="M66 66C67 100 60 124 62 150" stroke="#8fc7a4" strokeWidth="4" fill="none" />
    <g key={fresh} className={fresh ? "sway" : ""}>{list.map((s, i) => {
      const a = -Math.PI / 2 + ((i + 0.5) / list.length - 0.5) * Math.PI * 1.62, at = (r: number, t = a) => `${f(66 + r * Math.cos(t))} ${f(66 + r * Math.sin(t))}`, x = 66 + 42 * Math.cos(a), y = 66 + 42 * Math.sin(a);
      return <g key={s.id} className={"seed" + (s.done ? " open" : "") + (s.id === fresh ? " new" : "")}>
        <path d={`M${at(9)}L${at(42)}`} stroke={s.done ? ink : "#b79be6"} strokeWidth={s.done ? 1.6 : 1} strokeDasharray={s.done ? undefined : "2 4"} />
        {!s.done && <circle cx={f(x)} cy={f(y)} r="3" fill="none" stroke="#b79be6" strokeWidth="1.4" />}
        <path className="tuft" fill="none" stroke={ink} strokeWidth="1.7" strokeLinecap="round" d={[-1.1, -0.72, -0.36, 0, 0.36, 0.72, 1.1].map((d) => `M${f(x)} ${f(y)}L${f(x + 19 * Math.cos(a + d))} ${f(y + 19 * Math.sin(a + d))}`).join("")} />
        <circle cx={at(12).split(" ")[0]} cy={at(12).split(" ")[1]} r={s.done ? 3.4 : 2} fill={s.done ? "#ffcb1f" : "#b79be6"} /></g>; })}</g>
    <circle cx="66" cy="66" r="8" fill="#ffcb1f" /></svg>;
}

/** Puts the cursor in the field. An empty list gets its first row, so there's something to type in. */
function focusField(id: string) {
  const box = document.getElementById(id); if (!box) return;
  const field = () => (box.matches("input,select,textarea") ? box : box.querySelector<HTMLElement>("input,select,textarea"));
  const land = () => { const el = field() ?? box.querySelector<HTMLElement>("button"); if (!el) return; el.focus({ preventScroll: true }); el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  const add = box.querySelector<HTMLButtonElement>("button[data-add]");
  if (!field() && add) { add.click(); requestAnimationFrame(() => requestAnimationFrame(land)); } else land();
}

export function Progress({ me, contactTouched }: { me: Me; contactTouched?: boolean }) {
  const go = useGo(), [members] = useLoad((a) => a.members(), []), [contact, ready] = useLoad<Contact | null>((a) => a.contact(), null), [vouches] = useLoad((a) => a.vouches(), []);
  const list = steps(me, { members, contactSet: contactChosen(contact, contactTouched), vouching: vouches.filter((v) => v.outgoing && v.state !== "no").length >= 2 });
  const next = nextStep(list), waiting = list.find((s) => !s.done && s.waiting), now = list.filter((s) => s.done).map((s) => s.id).join(), before = useRef<string | null>(null), [fresh, setFresh] = useState("");
  useEffect(() => {
    if (!ready) return;
    const had = before.current; before.current = now; if (had === null) return;
    const id = now.split(",").find((x) => x && !had.split(",").includes(x)); if (!id) { setFresh((f) => (now.split(",").includes(f) ? f : "")); return; }
    setFresh(id);
  }, [now, ready]);
  // The good news stays up until there's been time to read it.
  useEffect(() => { if (!fresh) return; const t = setTimeout(() => setFresh(""), 9000); return () => clearTimeout(t); }, [fresh]);
  const got = list.find((s) => s.id === fresh && s.done)?.got;
  if (!ready) return <div className="clock" style={{ minHeight: 186 }}><style>{css}</style></div>;
  if (!next && !waiting && !got) return <p className="whole"><style>{css}</style><Clock list={list} fresh="" ink="var(--violet-ink)" />Your card is complete.</p>;
  return <section className="clock" aria-label="Your profile so far"><style>{css}</style><Clock list={list} fresh={fresh} />
    <div><p role="status" className="got">{got}</p>{next ? <button type="button" onClick={() => (next.anchor.startsWith("/") ? go(next.anchor) : focusField(next.anchor))}>{next.label}</button> : waiting ? <button type="button" onClick={() => go("/account/verify")}>Waiting to be verified</button> : <strong>That’s everything.</strong>}
      {!got && <p>{next?.brings ?? "You’ll be in search as soon as that’s done."}</p>}</div></section>;
}
