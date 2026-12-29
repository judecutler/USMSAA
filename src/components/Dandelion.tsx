"use client";
// The hero picture. Every seed is a real community from the school list: hover or tap one for its name.
import { useState } from "react";
import { useGo } from "@/lib/nav";
import { bases, shortName } from "@/data/bases";
import { leadSchool } from "@/data/schools";
const f = (n: number) => n.toFixed(1), CX = 250, CY = 262;
const seeds = bases.map((b, i) => {
  const loose = i % 6 === 2, a = i * 2.39996, r = loose ? 0 : 74 + 118 * Math.sqrt((i * 37 % bases.length) / bases.length);
  const k = Math.floor(i / 6);
  const x = loose ? 395 + (k * 61) % 225 + (k % 3) * 9 : CX + r * Math.cos(a), y = loose ? 26 + (k * 97) % 420 : CY + r * Math.sin(a);
  return { b, x, y, a: loose ? -0.5 + (k % 5) * 0.22 : a, loose, k };
});
function Seed({ x, y, a, on, closed }: { x: number; y: number; a: number; on: boolean; closed: boolean }) {
  const tuft = [-1.1, -0.72, -0.36, 0, 0.36, 0.72, 1.1].map((d) => `M${f(x)} ${f(y)}L${f(x + 17 * Math.cos(a + d))} ${f(y + 17 * Math.sin(a + d))}`).join("");
  return <><path d={`M${f(x - 26 * Math.cos(a))} ${f(y - 26 * Math.sin(a))}L${f(x)} ${f(y)}`} stroke="#b79be6" strokeWidth="1.2" />
    <path d={tuft} stroke={on ? "#ffcb1f" : closed ? "#b79be6" : "#fff"} strokeWidth={on ? 2.4 : 1.3} strokeLinecap="round" />
    <circle cx={f(x - 27 * Math.cos(a))} cy={f(y - 27 * Math.sin(a))} r={on ? 5 : 3} fill="#ffcb1f" /></>;
}
export function Dandelion() {
  const [on, setOn] = useState("sasebo"), go = useGo(), cur = seeds.find((s) => s.b.id === on)!;
  return <figure className="dandy"><svg viewBox="0 0 650 520" role="img" aria-label="A dandelion losing its seeds. Each seed is a community with a DoDEA school, open or closed.">
    <path d={`M${CX} ${CY}C${CX + 6} 370 ${CX - 34} 440 ${CX - 22} 520`} stroke="#8fc7a4" strokeWidth="7" fill="none" />
    <circle cx={CX} cy={CY} r="15" fill="#ffcb1f" />
    {seeds.filter((s) => !s.loose).map((s) => <path key={s.b.id} d={`M${CX} ${CY}L${f(s.x - 27 * Math.cos(s.a))} ${f(s.y - 27 * Math.sin(s.a))}`} stroke="#6d45ab" strokeWidth="1" />)}
    {seeds.map((s) => <g key={s.b.id} className={s.loose ? "drift" : ""} style={s.loose ? { animationDelay: -(s.k * 1.7) + "s" } : undefined} onPointerEnter={() => setOn(s.b.id)} onClick={() => go("/schools/" + leadSchool(s.b).id)}>
      <circle cx={f(s.x)} cy={f(s.y)} r="17" fill="transparent" /><Seed {...s} on={s.b.id === on} closed={s.b.closed} /></g>)}
  </svg><figcaption><strong>{leadSchool(cur.b).short}</strong>, {shortName(cur.b)}{cur.b.closed ? ". Closed." : ""}</figcaption></figure>;
}
