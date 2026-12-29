"use client";
import { booksOf, giveUrl, useBooks } from "@/lib/yearbooks";
/** A shelf of spines. Each one opens that year's scan. */
export function Yearbooks({ school }: { school: string }) {
  useBooks(); const all = booksOf(school); if (!all.length) return null;
  const tens = [...new Set(all.map((b) => Math.floor(b.year / 10) * 10))];
  return <section className="yb"><style>{`.yb{margin:0 0 36px}.yb h3{margin:0 0 14px}.yb .tens{display:flex;flex-wrap:wrap;gap:16px 26px}.yb .tens>div>b{display:block;font:600 14px var(--sans);color:var(--soft);margin-bottom:5px}.yb .tens span{display:flex;flex-wrap:wrap;gap:3px;border-bottom:4px solid var(--line)}.yb .tens a{position:relative;display:flex;align-items:center;justify-content:center;width:29px;height:52px;border-radius:2px 2px 0 0;background:var(--sun);color:var(--on-sun);box-shadow:inset 3px 0 0 #ffffff55,inset -2px 0 0 #0002;font:700 14px var(--sans);text-decoration:none;transition:transform .15s}.yb .tens a:hover,.yb .tens a:focus-visible{transform:translateY(-6px)}.yb .small{margin:14px 0 0}`}</style>
    <h3>Yearbooks</h3><div className="tens">{tens.map((d) => <div key={d}><b>{d}s</b><span>{all.filter((b) => Math.floor(b.year / 10) * 10 === d).map((b) => <a key={b.url} href={b.url} target="_blank" rel="noopener" title={`${b.year}${b.note ? ", " + b.note : ""}`}><i className="sr">{String(b.year).slice(0, 2)}</i>{String(b.year).slice(2)}<i className="sr"> yearbook{b.note && ", " + b.note}, PDF</i></a>)}</span></div>)}</div>
    <p className="small">Scanned by the American Overseas Schools Historical Society. The files are large, so give one a minute. <a href={giveUrl}>Have a year that’s missing?</a></p></section>;
}
