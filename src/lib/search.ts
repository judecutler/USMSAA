// One search over everything the person is allowed to see. Members and posts arrive already filtered by the database.
import { bases, life } from "@/data/bases";
import { famous } from "@/data/history";
import { openName, roleName } from "./config";
import type { Member, News, Post, Scholarship } from "./types";
export type Hit = { group: "Members" | "Schools" | "Scholarships" | "Histories" | "News"; title: string; sub: string; href: string; out?: boolean };
export type Corpus = { members: Member[]; posts: Post[]; news: News[]; scholarships: Scholarship[] };
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const place = (id: string) => bases.find((b) => b.id === id)?.name ?? "";
type Row = Hit & { head: string; all: string };
export function index(c: Corpus): Row[] {
  const row = (h: Hit, more: unknown[]): Row => ({ ...h, head: fold(h.title), all: fold([h.title, h.sub, ...more].filter(Boolean).join(" ")) });
  return [
    ...c.members.map((m) => row({ group: "Members", title: m.full_name, sub: [m.school, m.class_year].filter(Boolean).join(" ") || roleName[m.role], href: "/members/" + m.slug }, [m.headline, roleName[m.role], ...m.topics, ...m.open_to.map((o) => openName[o]), ...m.career.flatMap((x) => [x.title, x.org]), ...m.education.map((x) => x.school), ...(m.stops ?? []).map((s) => place(s.base))])),
    ...bases.map((b) => row({ group: "Schools", title: b.name, sub: b.place + (b.closed ? ", closed" : ""), href: "/schools/" + b.id }, [...b.schools, life[b.id]?.mascot])),
    ...c.scholarships.map((s) => row({ group: "Scholarships", title: s.name, sub: s.amount ?? s.who ?? "", href: s.url, out: true }, [s.who])),
    ...famous.map((f) => row({ group: "Histories", title: f.name, sub: `${f.school}, ${f.place}`, href: "/schools/" + f.base }, [f.known])),
    ...c.posts.map((p) => row({ group: "Histories", title: p.title, sub: place(p.base), href: "/schools/" + p.base }, [p.body, p.year])),
    ...c.news.map((n) => row({ group: "News", title: n.title, sub: n.source, href: n.url, out: true }, [])),
  ];
}
export const groups: Hit["group"][] = ["Members", "Schools", "Scholarships", "Histories", "News"];
/** Every word must appear. Titles that start with the query come first. */
export function find(rows: Row[], q: string): Hit[] {
  const w = fold(q).split(/\s+/).filter(Boolean); if (!w.length) return [];
  const score = (r: Row) => (r.head.startsWith(w.join(" ")) ? 3 : 0) + (w.every((x) => r.head.includes(x)) ? 2 : 0) + (r.head.split(/\W+/).some((t) => t.startsWith(w[0])) ? 1 : 0);
  return rows.filter((r) => w.every((x) => r.all.includes(x))).map((r) => [score(r), r] as const).sort((a, b) => b[0] - a[0]).map(([, r]) => r);
}
