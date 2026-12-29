"use client";
// Yearbooks belong to the American Overseas Schools Historical Society. We point at their shelves and copy nothing.
import data from "@/data/yearbooks.json";
type Shelf = { id: number; path: string; name: string; years?: string; history: boolean };
const shelves = data as Record<string, Shelf[]>, AOSHS = "https://aoshs.org";
export const yearsIn = (s: string) => s.split(",").flatMap((r) => { const [a, b = a] = r.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
export const yearbookShelves = (school: string) => shelves[school] ?? [];
export function Yearbooks({ school }: { school: string }) {
  const list = yearbookShelves(school); if (!list.length) return null;
  const all = [...new Set(list.flatMap((s) => (s.years ? yearsIn(s.years) : [])))].sort((a, b) => a - b), from = Math.floor(all[0] / 10) * 10, tens = all.length ? Array.from({ length: Math.floor(all[all.length - 1] / 10) - from / 10 + 1 }, (_, i) => from + i * 10) : [];
  return <section className="yb"><style>{`.yb{margin:28px 0 8px;padding:22px 0 6px;border-top:1px solid var(--line)}.yb .tens{display:flex;flex-wrap:wrap;gap:10px 22px;margin:14px 0 18px}.yb .tens div{display:grid;gap:5px}.yb .tens b{font:600 14px var(--sans);color:var(--soft)}.yb .tens span{display:grid;grid-template-columns:repeat(10,9px);gap:3px}.yb i{height:30px;border-radius:1px;background:var(--line)}.yb i.in{background:var(--sun);box-shadow:inset 0 0 0 1px #0003}.yb ul{display:grid;gap:4px}.yb li{display:flex;flex-wrap:wrap;gap:2px 18px;align-items:center}.yb li a{min-height:44px;display:inline-flex;align-items:center}`}</style>
    <h3>Yearbooks</h3><p style={{ margin: 0 }}>{all.length ? `${all.length} years scanned between ${all[0]} and ${all[all.length - 1]}, free to read` : "Free to read"} at the American Overseas Schools Historical Society.</p>
    {!!tens.length && <div className="tens" role="img" aria-label={`Years with a yearbook: ${list.map((s) => s.years).filter(Boolean).join(", ").replace(/-/g, " to ").replace(/,/g, ", ")}`}>{tens.map((d) => <div key={d}><b>{d}s</b><span>{Array.from({ length: 10 }, (_, i) => <i key={i} className={all.includes(d + i) ? "in" : ""} title={`${d + i}${all.includes(d + i) ? "" : ", not in the collection"}`} />)}</span></div>)}</div>}
    <ul>{list.map((s) => <li key={s.id}><a href={`${AOSHS}/collections/yearbooks/${s.path}/${s.id}/`}>{list.length > 1 ? s.name : "Open the yearbooks"}</a>{s.history && <a href={`${AOSHS}/collections/school-histories/${s.path}/${s.id}/`}>School history</a>}</li>)}</ul>
    <p className="small">Recent years stay offline to protect current students. Have a missing one? <a href={AOSHS + "/support/archive-donations/"}>Send it to the archive</a></p></section>;
}
