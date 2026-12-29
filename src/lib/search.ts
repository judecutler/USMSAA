// One search over everything the person is allowed to see. Members and posts arrive already filtered by the database.
import { areaOf, baseById, bases, life } from "@/data/bases";
import { famous } from "@/data/history";
import { schoolById, schoolsAt } from "@/data/schools";
import { everyBook } from "./yearbooks";
import { openName, roleName } from "./config";
import { activityOf, compKey, seriesName } from "./archive";
import type { StoredResult } from "./archive-types";
import type { Member, News, Post, Scholarship } from "./types";
export type Hit = { group: "Members" | "Yearbooks" | "Schools" | "Archive" | "Scholarships" | "Histories" | "News"; title: string; sub: string; href: string; out?: boolean };
export type Corpus = { members: Member[]; posts: Post[]; news: News[]; scholarships: Scholarship[]; results?: StoredResult[] };
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const place = (id: string) => baseById(id)?.name ?? "";
type Row = Hit & { head: string; all: string };
/** One hit per competition, findable by any school, event or name in it. Results outside Far East and Euros belong to a school's record book instead. */
function events(results: StoredResult[]): Row[] {
  const by = new Map<string, StoredResult[]>(); for (const r of results) if (r.series && r.state === "approved") { const k = compKey(r), l = by.get(k); if (l) l.push(r); else by.set(k, [r]); }
  const school = (r: StoredResult) => schoolById(r.school)?.short ?? r.school_text ?? "";
  return [...by].sort((a, b) => b[1][0].year - a[1][0].year).map(([k, l]) => { const won = [...new Set(l.filter((r) => r.kind === "team" && r.place === 1).map(school).filter(Boolean))], title = `${l[0].year} ${seriesName[l[0].series!]} ${activityOf(l[0].activity).name}`;
    return { group: "Archive", title, sub: won.length ? "Won by " + won.slice(0, 3).join(", ") + (won.length > 3 ? ` and ${won.length - 3} more` : "") : `${l.length} result${l.length > 1 ? "s" : ""}`, href: "/archive/" + k, head: fold(title), all: fold([title, l[0].activity, ...new Set(l.flatMap((r) => [schoolById(r.school)?.name, school(r), r.event, r.name]))].filter(Boolean).join(" ")) }; });
}
export function index(c: Corpus): Row[] {
  const row = (h: Hit, more: unknown[]): Row => ({ ...h, head: fold(h.title), all: fold([h.title, h.sub, ...more].filter(Boolean).join(" ")) });
  return [
    ...c.members.map((m) => row({ group: "Members", title: m.full_name, sub: [m.school, m.class_year].filter(Boolean).join(" ") || roleName[m.role], href: "/members/" + m.slug }, [m.headline, roleName[m.role], ...m.topics, ...m.open_to.map((o) => openName[o]), ...m.career.flatMap((x) => [x.title, x.org]), ...m.education.map((x) => x.school), ...(m.stops ?? []).map((s) => place(s.base))])),
    // One hit per high school. A community without one is found under its first school. The lead school also answers to the others there.
    ...bases.flatMap((b) => { const all = schoolsAt(b.id), high = all.filter((x) => x.level === "high" || x.level === "unit"); return (high.length ? high : all.slice(0, 1)).map((x, i) => row({ group: "Schools", title: x.name, sub: areaOf(b) + (b.closed ? ", closed" : ""), href: "/schools/" + x.id }, [x.short, b.name, life[b.id]?.mascot, ...(i ? [] : all.map((y) => y.name)), ...(i ? [] : b.schools)])); }),
    ...everyBook().map((b) => { const s = schoolById(b.school)!; return row({ group: "Yearbooks", title: `${s.short} ${b.year}`, sub: "Yearbook" + (b.note ? ", " + b.note : ""), href: b.url, out: true }, [s.name, place(s.base), "yearbook"]); }),
    ...events(c.results ?? []),
    ...c.scholarships.map((s) => row({ group: "Scholarships", title: s.name, sub: s.amount ?? s.who ?? "", href: s.url, out: true }, [s.who])),
    ...famous.map((f) => row({ group: "Histories", title: f.name, sub: `${f.school}, ${f.place}`, href: "/schools/" + f.base }, [f.known])),
    ...c.posts.filter((p) => p.kind !== "victory").map((p) => row({ group: "Histories", title: p.title, sub: place(p.base), href: "/schools/" + p.base }, [p.body, p.year])),
    ...c.news.map((n) => row({ group: "News", title: n.title, sub: n.source, href: n.url, out: true }, [])),
  ];
}
export const groups: Hit["group"][] = ["Members", "Yearbooks", "Schools", "Archive", "Scholarships", "Histories", "News"];
/** Every word must appear. Titles that start with the query come first. */
export function find(rows: Row[], q: string): Hit[] {
  const w = fold(q).split(/\s+/).filter(Boolean); if (!w.length) return [];
  const score = (r: Row) => (r.head.startsWith(w.join(" ")) ? 3 : 0) + (w.every((x) => r.head.includes(x)) ? 2 : 0) + (r.head.split(/\W+/).some((t) => t.startsWith(w[0])) ? 1 : 0);
  const dated = w.some((x) => /^(19|20)\d\d$/.test(x)); // a school has dozens of yearbooks, so they wait until a year is typed
  return rows.filter((r) => (dated || r.group !== "Yearbooks") && w.every((x) => r.all.includes(x))).map((r) => [score(r), r] as const).sort((a, b) => b[0] - a[0]).map(([, r]) => r);
}
