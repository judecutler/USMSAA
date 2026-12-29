"use client";
// Colleges and services, all in one colour. Files in public/logos are shapes only, so the page's own colour paints them.
const list: [string, string, number][] = [["army", "U.S. Army", .75], ["ucla", "UCLA", 3.09], ["navy", "U.S. Navy", .73], ["stanford", "Stanford", .65], ["air-force", "U.S. Air Force", 1.28], ["mit", "MIT", 1.89], ["marine-corps", "U.S. Marine Corps", 1], ["berkeley", "UC Berkeley", 1], ["space-force", "U.S. Space Force", 1]];
const inline: Record<string, string> = JSON.parse(process.env.NEXT_PUBLIC_LOGOS || "{}");
export function Marquee() {
  const row = (hidden: boolean) => <ul aria-hidden={hidden || undefined}>{list.map(([f, name, ratio]) => { const u = `url("${inline[f] ?? `/logos/${f}.png`}")`, h = ratio > 1.5 ? 34 : 62; return <li key={f}><span role="img" aria-label={name} style={{ width: h * ratio, height: h, maskImage: u, WebkitMaskImage: u }} /></li>; })}</ul>;
  return <div className="mq"><style>{`.mq{overflow:hidden;margin-top:44px;-webkit-mask:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}.mq>div{display:flex;width:max-content;animation:mq 46s linear infinite}.mq:hover>div{animation-play-state:paused}.mq ul{display:flex;align-items:center;gap:64px;padding-right:64px}.mq span{display:block;background:var(--violet-ink);-webkit-mask-size:contain;mask-size:contain;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:center;mask-position:center}@keyframes mq{to{transform:translateX(-50%)}}
@media(prefers-reduced-motion:reduce){.mq>div{width:auto}.mq ul{flex-wrap:wrap;gap:28px 40px;justify-content:center;padding:0}.mq ul+ul{display:none}}`}</style><div>{row(false)}{row(true)}</div></div>;
}
