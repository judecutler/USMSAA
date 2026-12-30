import { activityOf, claimants, ordinal, seriesName, type ArchiveRow } from "@/lib/archive";
/** Varsity letters. A letter is what they say they did. A medal on it comes from a result they claimed in the archive. */
const code: Record<string, string> = { football: "FB", "cross-country": "XC", volleyball: "VB", tennis: "TN", golf: "GF", basketball: "BB", wrestling: "WR", swimming: "SW", cheer: "CH", soccer: "SC", track: "TF", baseball: "BA", softball: "SB", marksmanship: "MK", drill: "DR", mun: "UN", "academic-bowl": "AB", journalism: "JN", stem: "ST", "speech-debate": "SD", leadership: "LD", culinary: "CU", math: "MA", languages: "WL", drama: "DM", music: "MU", creative: "CE", film: "FM" };
export type Letter = { activity: string; best: ArchiveRow | null; more: number };
export function lettersOf(m: { slug: string; sports?: string[] | null }, results: ArchiveRow[]): Letter[] {
  const medals = results.filter((r) => r.state === "approved" && r.series && r.place && r.place <= 3 && claimants(r).some((c) => c.slug === m.slug)), all = [...new Set([...(m.sports ?? []), ...medals.map((r) => r.activity)])];
  return all.map((activity) => { const l = medals.filter((r) => r.activity === activity).sort((a, b) => a.place! - b.place! || b.year - a.year); return { activity, best: l[0] ?? null, more: Math.max(0, l.length - 1) }; }).sort((a, b) => (a.best?.place ?? 9) - (b.best?.place ?? 9));
}
const said = (l: Letter) => (l.best ? `${seriesName[l.best.series!]} ${l.best.place === 1 ? "champion" : ordinal(l.best.place!)}, ${l.best.year}${l.more ? ` and ${l.more} more` : ""}` : "");
function Patch({ l, s }: { l: Letter; s: number }) {
  const t = { x: 24, y: 31, textAnchor: "middle" as const, fontFamily: "var(--slab)", fontWeight: 700, fontSize: 22, strokeLinejoin: "round" as const };
  return <svg width={s * (l.best ? 72 : 56) / 48} height={s * 40 / 48} viewBox={`-4 3 ${l.best ? 72 : 56} 40`} aria-hidden="true"><text {...t} fill="none" stroke="var(--violet-ink)" strokeWidth="13">{code[l.activity] ?? "AC"}</text><text {...t} fill="none" stroke="var(--sun)" strokeWidth="9">{code[l.activity] ?? "AC"}</text><text {...t} fill="#43207d">{code[l.activity] ?? "AC"}</text>
    {l.best && <g><circle cx="58" cy="23" r="9" className={"m" + l.best.place} stroke="#1d132b" strokeWidth="1.5" /><text x="58" y="27" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="var(--sans)" fill="#1d132b">{l.best.place}</text></g>}</svg>;
}
const css = `.ltrs{display:flex;flex-wrap:wrap;gap:8px 20px;margin:0;padding:0;list-style:none}.ltrs li{display:flex;align-items:center;gap:8px;line-height:1.25;font-size:15px}.ltrs b{display:block}.ltrs small{font-size:14px;color:var(--soft)}.ltrs .m1{fill:#ffcf33}.ltrs .m2{fill:#ccd2da}.ltrs .m3{fill:#dc9a5e}.ltrs.tight{gap:2px 4px}`;
export function Letters({ m, results, tight }: { m: { slug: string; sports?: string[] | null }; results: ArchiveRow[]; tight?: boolean }) {
  const l = lettersOf(m, results); if (!l.length) return null;
  return <ul className={"ltrs" + (tight ? " tight" : "")} aria-label="Varsity letters"><style href="usmsaa-letters" precedence="default">{css}</style>{l.map((x) => <li key={x.activity} title={[activityOf(x.activity).name, said(x)].filter(Boolean).join(". ")}><Patch l={x} s={tight ? 34 : 46} />{tight ? <span className="sr">{activityOf(x.activity).name} {said(x)}</span> : <span><b>{activityOf(x.activity).name}</b>{x.best && <small>{said(x)}</small>}</span>}</li>)}</ul>;
}
