"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { News } from "@/lib/types";

export type StoryKind = "airdrop" | "sports" | "arts" | "award" | "general";
export const storyKind = ({ title, url }: Pick<News, "title" | "url">): StoryKind => {
  const t = title + " " + url.replace(/[-/]/g, " "), has = (r: RegExp) => r.test(t);
  return has(/christmas drop|air ?drop|\bholiday|santa/i) ? "airdrop" : has(/\b(arts?|artists?|music\w*|band|choir|drama|theat(?:er|re) (?:production|festival)|film|photograph\w*|mural|jazz)\b/i) ? "arts"
    : has(/\bsports?\b|far east|championship|\bchamps?\b|wrestl|football|volleyball|basketball|soccer|tennis|\bgolf|cross country|track and|baseball|softball|marksmanship|swim|cheer(?:lead|\b)/i) ? "sports" : has(/award|scholar|of the year|honor|medal|\bwins?\b|recogni|\bnamed\b/i) ? "award" : "general";
};
const V = "#43207c", Y = "#ffcb1f", W = "#fff", M = "#8f6cc9", L = "#cdb4f7"; // flat colours that hold in both themes
const ring = (n: number, f: (a: number) => ReactNode) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2)), at = (r: number, a: number, x: number, y: number) => [x + r * Math.cos(a), y + r * Math.sin(a)].map((n) => n.toFixed(1));
const art: Record<StoryKind, ReactNode> = {
  // A running track from above.
  sports: <><rect width="640" height="360" fill={Y} />{[150, 128, 106, 84].map((h, i) => <rect key={h} x={320 - h - 130} y={180 - h} width={2 * h + 260} height={2 * h} rx={h} fill={i === 3 ? W : V} stroke={W} strokeWidth="4" />)}<path d="M320 96v168M190 180h260" stroke={V} strokeWidth="4" /><circle cx="320" cy="180" r="30" fill="none" stroke={V} strokeWidth="4" /><path d="M400 30v66" stroke={Y} strokeWidth="10" /></>,
  // A canvas on an easel, with a brush stroke across it.
  arts: <><rect width="640" height="360" fill={M} /><path d="M320 20 210 360M320 20l110 340M320 20v340" stroke={V} strokeWidth="14" /><rect x="180" y="56" width="280" height="190" fill={W} stroke={V} strokeWidth="8" /><circle cx="390" cy="116" r="30" fill={Y} /><path d="M212 206c40-70 72-70 96-24s60 30 118-20" fill="none" stroke={V} strokeWidth="22" strokeLinecap="round" /><rect x="166" y="246" width="308" height="16" fill={Y} /></>,
  // A rosette.
  award: <><rect width="640" height="360" fill={V} /><path d="M272 190 236 344l50-26 34 40V200zM368 190l36 154-50-26-34 40V200z" fill={M} />{ring(12, (a) => { const [x, y] = at(84, a, 320, 146); return <circle key={a} cx={x} cy={y} r="26" fill={Y} />; })}<circle cx="320" cy="146" r="84" fill={Y} /><circle cx="320" cy="146" r="60" fill={W} /><path d="m320 104 12.300 26 28.700 4-20.900 20 5.100 28.500L320 169l-25.200 13.500 5.100-28.500-20.900-20 28.700-4z" fill={V} /></>,
  // Boxes coming down under parachutes.
  airdrop: <><rect width="640" height="360" fill={L} /><path d="M0 318q160-34 320-8t320-12v62H0z" fill={V} />{([[180, 100, 1.2], [400, 78, 0.85], [510, 176, 0.65]] as const).map(([x, y, s]) => <g key={x} transform={`translate(${x} ${y}) scale(${s})`}><path d="M-76 0-14 92M-26 0-8 92M26 0 8 92M76 0 14 92" stroke={V} strokeWidth="3" /><path d="M-76 0a76 66 0 0 1 152 0q-12-12-25 0-12-12-25 0-13-12-26 0-13-12-26 0-12-12-25 0-13-12-25 0z" fill={W} stroke={V} strokeWidth="4" /><path d="M-26 0a26 66 0 0 1 52 0q-13-12-26 0-13-12-26 0z" fill={Y} stroke={V} strokeWidth="4" /><rect x="-24" y="92" width="48" height="40" fill={Y} stroke={V} strokeWidth="4" /><path d="M0 92v40M-24 112h48" stroke={V} strokeWidth="4" /></g>)}</>,
  // A schoolhouse with its flagpole.
  general: <><rect width="640" height="360" fill={L} /><path d="M0 300h640v60H0z" fill={M} /><rect x="120" y="172" width="400" height="128" fill={W} /><path d="M108 172h424v-22H108z" fill={V} /><rect x="256" y="112" width="128" height="188" fill={V} /><path d="M244 112 320 62l76 50z" fill={Y} /><circle cx="320" cy="146" r="18" fill={W} /><path d="M320 136v10l8 5" stroke={V} strokeWidth="4" fill="none" /><rect x="292" y="222" width="56" height="78" fill={Y} />{[144, 200, 402, 458].flatMap((x) => [192, 246].map((y) => <rect key={x + "-" + y} x={x} y={y} width="38" height="34" fill={L} />))}<path d="M576 300V70" stroke={V} strokeWidth="7" /><path d="M576 74h-48v32h48z" fill={Y} /></>,
};
/** The story's own picture, from the publisher's site. If there isn't one, a drawing that is plainly a drawing. */
export function NewsImage({ story, lead }: { story: News; lead?: boolean }) {
  const [bad, setBad] = useState(""), img = useRef<HTMLImageElement>(null), src = story.image && /^https:/.test(story.image) && bad !== story.image ? story.image : null;
  useEffect(() => { const i = img.current; if (src && i?.complete && !i.naturalWidth) setBad(src); }, [src]); // it may have failed before React was listening
  return <figure className={"nimg" + (lead ? " lead-img" : "")}><style href="news-image" precedence="default">{`.nimg{margin:0}.nimg img,.nimg svg{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:4px;background:var(--wash)}.nimg.lead-img img,.nimg.lead-img svg{aspect-ratio:3/2}.nimg figcaption{font-size:13px;color:var(--soft);margin-top:6px}`}</style>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {src ? <><img ref={img} src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(src)} /><figcaption>Picture: {story.source}</figcaption></>
      : <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{art[storyKind(story)]}</svg>}</figure>;
}
