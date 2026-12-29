// Everything the site says about results is worked out here, from one flat list. No screen keeps its own copy.
import type { Division, Result, Series, StoredResult } from "./archive-types";
import type { Api, Member } from "./types";
import { schoolById, schoolFromText } from "@/data/schools";

export type Unit = "time" | "distance" | "count";
/** `match` is tested against eventKey(). It must mean the same in JavaScript and Postgres, because the seed copies these into the database. */
export type EventRule = { match: string; name: string; unit: Unit; better: "lower" | "higher"; lo: number; hi: number };
export type Activity = { id: string; name: string; kind: "sport" | "academic" | "arts"; events: EventRule[]; order: string[] };
export type Person = { slug: string; name: string };
/** What results() really returns: a team win can belong to several people, which claimed_by alone can't say. */
export type ArchiveRow = StoredResult & { claims?: Person[]; claim_state?: "approved" | "pending" | null };
/** Two calls the archive adds beyond Api. Reach them through archiveApi(api). */
export type ArchiveExtra = { hideName(resultId: string, note?: string): Promise<void> };
export const archiveApi = (a: Api) => a as Api & ArchiveExtra;
export type Row = Omit<Result, "id">;
export type Draft = Partial<Row> & { raw: string };
export type Problem = { field: "activity" | "year" | "event" | "place" | "school" | "mark" | "name" | "src"; text: string; stop?: boolean };

const T = (name: string, lo: number, hi: number): EventRule => ({ name, match: `(^| )${name}$`, unit: "time", better: "lower", lo, hi });
const D = (name: string, lo: number, hi: number): EventRule => ({ name, match: `(^| )${name}$`, unit: "distance", better: "higher", lo, hi });
// The limits are a little past world records on one side and a slow walk on the other. Seconds and metres.
const running = [T("100 m", 9.5, 30), T("200 m", 19, 60), T("400 m", 42.9, 150), T("800 m", 100, 420), T("1500 m", 205, 780), T("1600 m", 218, 840), T("mile", 220, 840), T("3000 m", 438, 1500), T("3200 m", 470, 1620), T("2 mile", 473, 1620), T("5000 m", 750, 2700),
  T("100 m hurdles", 12, 40), T("110 m hurdles", 12.7, 40), T("300 m hurdles", 33, 110), T("400 m hurdles", 45.8, 150), T("4x100 m relay", 36.5, 110), T("4x200 m relay", 78, 220), T("4x400 m relay", 173, 480), T("4x800 m relay", 420, 1080), { ...T("sprint medley", 90, 480), match: "sprint medley( relay)?$" }, { ...T("distance medley", 540, 1500), match: "distance medley( relay)?$" }];
const field = [D("high jump", 0.8, 2.46), D("pole vault", 1, 6.4), D("long jump", 1.5, 9), D("triple jump", 4, 18.4), D("shot put", 2, 24), D("discus", 5, 76), D("javelin", 5, 105)];
const a = (kind: Activity["kind"], id: string, name: string, events: EventRule[] = [], order: string[] = events.map((e) => e.name)): Activity => ({ id, name, kind, events, order });
/** The order here is the order on screen. Boys and girls share an activity and are told apart by the event. */
export const activities: Activity[] = [
  a("sport", "football", "Football"), a("sport", "cross-country", "Cross country", [T("5 km", 750, 3000), T("5000 m", 750, 3000), T("3.1 mile", 750, 3000), T("3 mile", 720, 2900), T("4 km", 600, 2400), T("team relay", 300, 6000)]),
  a("sport", "volleyball", "Volleyball"), a("sport", "tennis", "Tennis", [], ["Boys singles", "Boys doubles", "Girls singles", "Girls doubles", "Mixed doubles"]), a("sport", "golf", "Golf"),
  a("sport", "basketball", "Basketball"), a("sport", "wrestling", "Wrestling"), a("sport", "swimming", "Swimming", [{ name: "swim", match: "(freestyle|backstroke|breaststroke|butterfly|medley|relay)$", unit: "time", better: "lower", lo: 9, hi: 2400 }]), a("sport", "cheer", "Cheer"),
  a("sport", "soccer", "Soccer"), a("sport", "track", "Track and field", [...running, ...field]), a("sport", "baseball", "Baseball"), a("sport", "softball", "Softball"), a("sport", "marksmanship", "Marksmanship"), a("sport", "drill", "JROTC drill"),
  a("academic", "mun", "Model UN"), a("academic", "academic-bowl", "Academic bowl"), a("academic", "journalism", "Journalism"), a("academic", "stem", "STEM"), a("academic", "speech-debate", "Speech and debate"), a("academic", "leadership", "Leadership"), a("academic", "culinary", "Culinary arts"), a("academic", "math", "Math"), a("academic", "languages", "World languages"),
  a("arts", "drama", "Drama"), a("arts", "music", "Band and choir"), a("arts", "creative", "Creative expressions"), a("arts", "film", "Film"),
];
const upper1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Never fails: a result whose activity isn't in the list yet is still shown. */
export const activityOf = (id: string): Activity => activities.find((x) => x.id === id) ?? { id, name: upper1(id.replace(/-/g, " ")), kind: "sport", events: [], order: [] };
const ACTIVITY_ALIAS: Record<string, string> = { "track & field": "track", "track-and-field": "track", xc: "cross-country", "model united nations": "mun", cheerleading: "cheer", jrotc: "drill", "brain bowl": "academic-bowl", band: "music", choir: "music", debate: "speech-debate" };
export const activityFromText = (t: string): string | undefined => { const k = t.trim().toLowerCase(); return (activities.find((x) => x.id === k || x.name.toLowerCase() === k || x.id === k.replace(/[^a-z]+/g, "-"))?.id) ?? ACTIVITY_ALIAS[k]; };

export const seriesName: Record<Series, string> = { "far-east": "Far East", euros: "Euros" };
export const compKey = (r: { series: Series | null; activity: string; year: number }) => `${r.series}-${r.activity}-${r.year}`;
export function parseCompKey(k: string): { series: Series; activity: string; year: number } | null {
  const m = /^(far-east|euros)-([a-z0-9-]+)-(\d{4})$/.exec(k); return m ? { series: m[1] as Series, activity: m[2], year: +m[3] } : null;
}

/** One spelling per event, so "Girls 1,600-meter run" and "girls 1600m" are the same line in a record book. */
export function cleanEvent(raw: string, activity?: string): string {
  let s = raw.replace(/[’‘]/g, "'").replace(/[×✕]/g, "x").replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/\s+/g, " ").trim().replace(/[:.]$/, "");
  s = s.replace(/^(men|boy)('?s'?|s')?(?= |$)/i, "Boys").replace(/^(women|girl)('?s'?|s')?(?= |$)/i, "Girls").replace(/^(.+?) ?\(?\b(boys|girls)\)?$/i, (_, e, g) => `${upper1(g.toLowerCase())} ${e}`);
  s = s.replace(/\b4 ?x ?(\d{3})( ?-?(m|meters?|metres?))?\b( relay)?/i, "4x$1 m relay").replace(/(^| )(\d{2,5})[ -]?(m|meters?|metres?)\b/gi, "$1$2 m").replace(/\b(\d{1,2})[ -]?(k|km|kilomet(?:er|re)s?)\b/gi, "$1 km").replace(/ (run|dash)$/i, "").replace(/\b(\d{2,3})[ -]?(lbs?|pounds?)\b\.?/gi, "$1 lb");
  if (activity === "wrestling") s = s.replace(/^((?:boys|girls) )?(\d{2,3})$/i, "$1$2 lb");
  if (activity === "track") s = s.replace(/^((?:boys|girls) )?(\d{3,4})( hurdles)?$/i, "$1$2 m$3").replace(/\bshot$/i, "shot put").replace(/\b(1 )?mile$/i, "mile");
  return upper1(s.replace(/\b(Relay|Hurdles|Jump|Put|Vault|Discus|Javelin|Mile|Singles|Doubles|Long|High|Triple|Pole|Shot|Medley|Sprint|Distance)\b/g, (w) => w.toLowerCase()));
}
export const eventKey = (e: string | null | undefined) => (e ? cleanEvent(e).toLowerCase() : "");
export const ruleFor = (activity: string, event: string | null | undefined): EventRule | undefined => { const k = eventKey(event); return k ? activityOf(activity).events.find((r) => new RegExp(r.match).test(k)) : undefined; };
/** Doubles and relays are shared, so more than one person can claim them. */
export const isShared = (r: Pick<Result, "kind" | "event">) => r.kind === "team" || /relay|medley|doubles|duo|duet|ensemble|pair/i.test(r.event ?? "");

export type Mark = { unit: Unit; value: number };
/** Seconds, metres or a plain count. Without a unit, "38-6" is read as feet and inches, and a bare number as a count. */
export function parseMark(raw: string | null | undefined, unit?: Unit): Mark | null {
  const s = (raw ?? "").toLowerCase().replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/\(.*?\)/g, "").replace(/,(?=\d{3})/g, "").trim();
  const out = (u: Unit, value: number): Mark | null => (unit && unit !== u) || !Number.isFinite(value) ? null : { unit: u, value: Math.round(value * 1e4) / 1e4 };
  let m = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2}(?:\.\d+)?) ?[hw]?$/.exec(s);
  if (m) return +m[3] < 60 && !(m[1] && +m[2] > 59) ? out("time", +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3]) : null;
  if ((m = /^(\d+(?:\.\d+)?) ?(?:s|secs?|seconds?)$/.exec(s))) return out("time", +m[1]);
  if ((m = /^(\d{1,3}) ?(?:-|'|ft\.?|feet|foot) ?-?(?:(\d{1,2}(?:\.\d+)?)(?: (\d)\/(\d))?)? ?(?:"|''|in\.?|inch(?:es)?)? ?w?$/.exec(s))) {
    const inches = +(m[2] ?? 0) + (m[3] && +m[4] ? +m[3] / +m[4] : 0);
    return inches < 12 ? out("distance", (+m[1] * 12 + inches) * 0.0254) : null;
  }
  if ((m = /^(\d+(?:\.\d+)?) ?(?:m|met(?:er|re)s?)$/.exec(s))) return out("distance", +m[1]);
  if (unit && unit !== "count" && (m = /^(\d+(?:\.\d+)?) ?[hw]?$/.exec(s))) return out(unit, +m[1]);
  if ((m = /^(\d+(?:\.\d+)?) ?(?:pts?|points?|votes?|strokes?|pins?)?$/.exec(s))) return out("count", +m[1]);
  return null;
}
/** Bigger is better, whatever the event, so any two marks in it can be compared. null when they can't, or when the mark is impossible: a misprint must never become a record. */
export function comparable(r: Pick<Result, "activity" | "event" | "mark">): number | null {
  const rule = ruleFor(r.activity, r.event), m = rule && parseMark(r.mark, rule.unit);
  return m && m.value >= rule.lo && m.value <= rule.hi ? (rule.better === "lower" ? -m.value : m.value) : null;
}

const approved = (rs: StoredResult[]) => rs.filter((r) => r.state === "approved");
const divRank = (d: string | null | undefined) => (d ? ["I", "II", "III"].indexOf(d) + 1 : 4);
const byPlace = (x: Result, y: Result) => (x.place ?? 999) - (y.place ?? 999);
export type Podium = { event: string; rows: ArchiveRow[]; rest: ArchiveRow[] };
export type Podiums = { teams: { division: Division | null; event: string | null; rows: ArchiveRow[] }[]; events: Podium[]; awards: ArchiveRow[]; total: number };
const eventRank = (act: Activity, e: string): number => {
  const k = eventKey(e), bare = k.replace(/^(boys|girls|mixed) /, ""), i = act.order.findIndex((o) => o.toLowerCase() === k || o.toLowerCase() === bare), lb = /(\d+) lb/.exec(k), n = /^\d+/.exec(bare);
  return (k.startsWith("girls") ? 5000 : 0) + (i >= 0 ? i : lb ? +lb[1] : /heavyweight/.test(k) ? 999 : n ? 200 + Math.min(4000, +n[0] / 10) : 4500);
};
export function podiums(results: ArchiveRow[], comp: string): Podiums {
  const rows = approved(results).filter((r) => r.series && compKey(r) === comp) as ArchiveRow[], act = activityOf(parseCompKey(comp)?.activity ?? "");
  const group = <G,>(rs: ArchiveRow[], key: (r: ArchiveRow) => string, make: (r: ArchiveRow, all: ArchiveRow[]) => G) => { const m = new Map<string, ArchiveRow[]>(); for (const r of rs) m.set(key(r), [...(m.get(key(r)) ?? []), r]); return [...m.values()].map((v) => make(v[0], v.sort(byPlace))); };
  const isTeam = (r: ArchiveRow) => r.kind === "team" && !ruleFor(r.activity, r.event);
  return {
    total: rows.length,
    teams: group(rows.filter(isTeam), (r) => (r.division ?? "") + "|" + eventKey(r.event), (r, all) => ({ division: r.division ?? null, event: r.event ?? null, rows: all })).sort((x, y) => divRank(x.division) - divRank(y.division) || eventRank(act, x.event ?? "") - eventRank(act, y.event ?? "")),
    events: group(rows.filter((r) => !isTeam(r) && r.kind !== "award"), (r) => (r.division ?? "") + "|" + eventKey(r.event), (r, all): Podium & { d: number } => ({ event: (r.event ?? "Individual") + (r.division ? `, Division ${r.division}` : ""), rows: all.filter((x) => x.place && x.place <= 3), rest: all.filter((x) => !x.place || x.place > 3), d: divRank(r.division) }))
      .sort((x, y) => x.d - y.d || eventRank(act, x.event.replace(/, Division.*/, "")) - eventRank(act, y.event.replace(/, Division.*/, ""))),
    awards: rows.filter((r) => r.kind === "award").sort((x, y) => (x.event ?? "").localeCompare(y.event ?? "") || byPlace(x, y)),
  };
}

const activityRank = (id: string) => { const i = activities.findIndex((x) => x.id === id); return i < 0 ? 999 : i; };
export type Titles = { series: Series; activity: string; titles: ArchiveRow[]; golds: number };
/** Team titles by activity, oldest first, and how many individual firsts sit beside them. */
export function schoolTitles(results: ArchiveRow[], school: string): Titles[] {
  const m = new Map<string, Titles>();
  for (const r of approved(results) as ArchiveRow[]) if (r.school === school && r.series && r.place === 1) {
    const k = r.series + r.activity, t = m.get(k) ?? { series: r.series, activity: r.activity, titles: [], golds: 0 }; m.set(k, t);
    if (r.kind === "team" && !ruleFor(r.activity, r.event)) t.titles.push(r); else t.golds++;
  }
  return [...m.values()].map((t) => ({ ...t, titles: t.titles.sort((x, y) => x.year - y.year) })).sort((x, y) => activityRank(x.activity) - activityRank(y.activity) || x.series.localeCompare(y.series));
}
export type RecordLine = { activity: string; event: string; unit: Unit; holders: ArchiveRow[] };
/** The best mark in each event. Equal bests are all kept, earliest first. Nobody types a record in as "the record": it is whatever is best. */
export function recordBook(results: ArchiveRow[], school: string): RecordLine[] {
  const m = new Map<string, { v: number; line: RecordLine }>();
  for (const r of approved(results) as ArchiveRow[]) {
    if (r.school !== school) continue;
    const v = comparable(r); if (v === null) continue;
    const k = r.activity + "|" + eventKey(r.event), old = m.get(k);
    if (!old || v > old.v) m.set(k, { v, line: { activity: r.activity, event: cleanEvent(r.event!, r.activity), unit: ruleFor(r.activity, r.event)!.unit, holders: [r] } });
    else if (v === old.v) old.line.holders.push(r);
  }
  return [...m.values()].map(({ line }) => ({ ...line, holders: line.holders.sort((x, y) => x.year - y.year) })).sort((x, y) => activityRank(x.activity) - activityRank(y.activity) || eventRank(activityOf(x.activity), x.event) - eventRank(activityOf(y.activity), y.event));
}
export const claimants = (r: ArchiveRow): Person[] => r.claims ?? (r.claimed_by ? [r.claimed_by] : []);
export const memberWins = (results: ArchiveRow[], slug: string): ArchiveRow[] => (approved(results) as ArchiveRow[]).filter((r) => claimants(r).some((c) => c.slug === slug)).sort((x, y) => y.year - x.year || byPlace(x, y));

// Names -------------------------------------------------------------------------------------------
const PRIVATE_YEARS = 5;
/** First year a name from this event can be shown to everyone. The youngest high schooler is 18 by then. */
export const namedFrom = (year: number) => year + PRIVATE_YEARS;
/** claimed_by is only ever filled in for a verified adult the viewer may see, so its presence is the "claimed, and an adult" half of the rule. */
export const mayName = (r: Pick<StoredResult, "year" | "claimed_by"> & { kind?: Result["kind"]; event?: string | null }, today: string): boolean =>
  namedFrom(r.year) <= +today.slice(0, 4) || (!!r.claimed_by && !(r.kind && isShared({ kind: r.kind, event: r.event })));
/** The name to print, or null. */
export const holder = (r: ArchiveRow, today: string): string | null => (mayName(r, today) ? r.name ?? (isShared(r) ? null : r.claimed_by?.name) ?? null : null);

export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.'’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const nameParts = (s: string) => plain(s).replace(/ (jr|sr|ii|iii|iv)$/, "").split(" ").filter(Boolean);
/** Surname plus first name or initial, ignoring accents and case. A stored line can name several people. */
export function nameMatches(member: string, stored: string | null | undefined): boolean {
  const m = nameParts(member); if (!stored || m.length < 2) return false;
  return stored.split(/\s*[,/&;]\s*|\s+and\s+/i).some((one) => { const s = nameParts(one); return s.length > 1 && s.at(-1) === m.at(-1) && (s[0] === m[0] || ((s[0].length === 1 || m[0].length === 1) && s[0][0] === m[0][0])); });
}
/** Could this person have been at that school that year? */
export function fitsSchool(m: Pick<Member, "school" | "class_year" | "stops">, r: Pick<Result, "school" | "year">): boolean {
  const s = schoolById(r.school); if (!s) return false;
  if (m.school && m.class_year && schoolFromText(m.school)?.id === s.id && r.year <= m.class_year && r.year >= m.class_year - 4) return true;
  return (m.stops ?? []).some((x) => x.base === s.base && !!x.from && x.from <= r.year && r.year <= (x.to ?? 9999));
}
/** Whether to offer "That's me". The database makes the real decision. */
export function couldBe(m: Pick<Member, "full_name" | "school" | "class_year" | "stops">, r: ArchiveRow): boolean {
  if (r.state !== "approved" || r.mine || (!isShared(r) && r.claimed_by)) return false;
  return r.name && r.kind !== "team" ? nameMatches(m.full_name, r.name) : fitsSchool(m, r);
}

// Checking what people send -------------------------------------------------------------------------
/** One spelling and no stray whitespace, applied to everything on its way in. */
export function tidy(r: Row): Row {
  const t = (s?: string | null) => s?.replace(/\s+/g, " ").trim() || null;
  return { series: r.series ?? null, activity: r.activity, year: Number(r.year), kind: r.kind, division: r.division || null, event: t(r.event) ? cleanEvent(t(r.event)!, r.activity) : null, place: r.place ? Number(r.place) : null, school: r.school || null, school_text: r.school ? null : t(r.school_text), name: t(r.name), mark: t(r.mark), note: t(r.note), src: (r.src ?? "").trim() };
}
const markText = (m?: string | null) => plain((m ?? "").replace(/ ?(pts?|points?)$/i, ""));
const sameMark = (x: Row, y: Row) => { const u = ruleFor(x.activity, x.event)?.unit, p = u && parseMark(x.mark, u), q = u && parseMark(y.mark, u); return p && q ? p.value === q.value : markText(x.mark) === markText(y.mark); };
const sameSlot = (x: Row, y: Row) => x.series === y.series && x.activity === y.activity && x.year === y.year && x.kind === y.kind && (x.division ?? null) === (y.division ?? null) && eventKey(x.event) === eventKey(y.event) && (x.place ?? null) === (y.place ?? null);
const sameSchool = (x: Row, y: Row) => (x.school ? x.school === y.school : !y.school && plain(x.school_text ?? "") === plain(y.school_text ?? ""));
/** The same fact, down to the mark and the name. Two members sending this is what approves it. */
export const sameRow = (x: Row, y: Row) => sameSlot(x, y) && sameSchool(x, y) && sameMark(x, y) && plain(x.name ?? "") === plain(y.name ?? "");
/** Already have it, though maybe with less detail (a hidden name, no mark). */
export const covers = (have: Row, r: Row) => sameSlot(have, r) && sameSchool(have, r) && (!r.mark || !have.mark || sameMark(have, r)) && (!r.name || !have.name || plain(have.name) === plain(r.name)) && (!!r.place || !r.name || !!have.name);
/** The bot. `stop` means it can't be saved like this; anything else goes to a person with the note attached. */
export function checkRow(row: Row, existing: StoredResult[], today = new Date().toISOString().slice(0, 10)): Problem[] {
  const r = tidy(row), out: Problem[] = [], add = (field: Problem["field"], text: string, stop = false) => out.push({ field, text, stop });
  if (!r.activity) add("activity", "Which activity?", true); else if (!activities.some((x) => x.id === r.activity)) add("activity", "We don't have this activity yet");
  if (!Number.isInteger(r.year) || r.year < 1946 || r.year > +today.slice(0, 4)) add("year", "Check the year", true);
  const live = existing.filter((x) => x.state === "approved");
  if (!r.school) { if (!r.school_text) add("school", "Which school?", true); else if (!live.some((x) => sameSchool(x, r))) add("school", "Not a school we know"); } else if (!schoolById(r.school)) add("school", "Not a school we know", true);
  if (r.place != null && (!Number.isInteger(r.place) || r.place < 1 || r.place > 500)) add("place", "Check the place", true);
  if (r.kind !== "team" && !r.event) add("event", "Which event?", true);
  if (!r.src) add("src", "Where is this from?", true);
  if (!r.series && !r.mark) add("mark", "A record needs a mark", true);
  const rule = ruleFor(r.activity, r.event), m = rule && r.mark ? parseMark(r.mark, rule.unit) : null;
  if (rule && r.mark && !m) add("mark", rule.unit === "time" ? "Can't read this as a time" : "Can't read this as a distance");
  if (rule && m && (m.value < rule.lo || m.value > rule.hi)) add("mark", `Not possible for the ${rule.name}`);
  if (!r.series && r.mark && !rule) add("event", "Not an event we keep records for");
  if (live.some((x) => covers(x, r))) add("school", "Already in the archive", true);
  else if (r.place) { const c = live.find((x) => sameSlot(x, r) && !sameSchool(x, r)); if (c) add("school", `We have ${schoolById(c.school)?.short ?? c.school_text} here`); }
  return out;
}

// Reading what people paste ------------------------------------------------------------------------
const HEAD: Record<string, string> = { year: "year", date: "year", event: "event", weight: "event", award: "event", category: "event", place: "place", pos: "place", position: "place", rank: "place", "#": "place", finish: "place", school: "school", team: "school", name: "name", athlete: "name", student: "name", winner: "name", mark: "mark", time: "mark", result: "mark", score: "mark", points: "mark", pts: "mark", distance: "mark", division: "division", div: "division", note: "note", notes: "note", activity: "activity", sport: "activity", source: "src", src: "src", url: "src", link: "src", gender: "gender", sex: "gender", series: "series", tournament: "series" };
function cells(line: string, d: string): string[] {
  const out: string[] = []; let s = "", q = false;
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"' && (q || !s)) { if (q && line[i + 1] === '"') { s += '"'; i++; } else q = !q; } else if (c === d && !q) { out.push(s.trim()); s = ""; } else s += c; }
  return [...out, s.trim()];
}
export const toDivision = (s: string): Division | null => { const k = s.toUpperCase().replace(/DIV(ISION|\.)?|\s|-/g, ""); return k === "I" || k === "1" ? "I" : k === "II" || k === "2" ? "II" : k === "III" || k === "3" ? "III" : null; };
const withSchool = (t: string): Pick<Row, "school" | "school_text"> => { const s = schoolFromText(t); return s ? { school: s.id, school_text: null } : { school: null, school_text: t || null }; };
const MARK = /^(?:\d{1,3}(?::\d{2}){1,2}(?:\.\d+)?|\d{1,3}\s?(?:-|'|ft\.?)\s?\d{0,2}(?:\.\d+)?"?|\d+(?:\.\d+)?)\s?(?:s|m|pts?|points?|ft\.?|feet|met(?:er|re)s|h|w)?$/i;
function entry(text: string): Omit<Draft, "raw"> | null {
  const parts = text.replace(/\s*\(([^)]+)\)/g, ", $1,").split(",").map((x) => x.trim()).filter(Boolean); let mark: string | null = null;
  const pull = (i: number) => { const p = parts[i]; if (MARK.test(p)) { mark = p; parts.splice(i, 1); return true; } const m = /^(.*[^\d\s:.-])\s+(\S+(?:\s(?:pts?|points?|m|ft|feet))?)$/i.exec(p); if (m && MARK.test(m[2])) { mark = m[2]; parts[i] = m[1]; return true; } return false; };
  for (let i = parts.length - 1; i >= 0 && !mark; i--) pull(i);
  if (!parts.length) return null;
  let at = parts.findIndex((p, i) => i > 0 && !!schoolFromText(p)); if (at < 0 && (parts.length === 1 || schoolFromText(parts[0]))) at = 0; if (at < 0) at = 1;
  const name = at > 0 ? parts.slice(0, at).join(" and ") : null, note = parts.slice(at + 1).join(", ") || null;
  return { ...withSchool(parts[at] ?? ""), name, mark, note, kind: name ? "individual" : "team" };
}
/** Turns pasted text into rows. Understands a table with a header, "120: Name, Kinnick, def. Name, Kadena, 5-2" and "1. Kinnick 98", with headings in between. */
export function parseTable(text: string): Draft[] {
  const lines = text.replace(/\r/g, "").replace(/^\uFEFF/, "").split("\n").map((l) => l.trim()).filter(Boolean); if (!lines.length) return [];
  for (const d of ["\t", ",", ";", "|"]) {
    const h = cells(lines[0], d).map((x) => HEAD[x.toLowerCase().replace(/[.:]$/, "")]); if (h.filter(Boolean).length < 2 || h.filter(Boolean).length < h.length / 2) continue;
    return lines.slice(1).filter((l) => !/^[\s|:-]+$/.test(l)).map((raw) => {
      const c = cells(raw, d), g = (k: string) => { const i = h.indexOf(k); return i < 0 ? "" : (c[i] ?? "").trim(); }, activity = activityFromText(g("activity")), event = [g("gender").replace(/^m$/i, "Boys").replace(/^[fw]$/i, "Girls"), g("event")].filter(Boolean).join(" ");
      const out: Draft = { raw, ...withSchool(g("school")), name: g("name") || null, mark: g("mark") || null, note: g("note") || null, event: event ? cleanEvent(event, activity) : null, place: parseInt(g("place").replace(/\D/g, ""), 10) || null, division: toDivision(g("division")), kind: g("name") ? "individual" : "team" };
      const y = /\b(19|20)\d{2}\b/.exec(g("year")); if (y) out.year = +y[0]; if (activity) out.activity = activity; if (g("src")) out.src = g("src");
      if (/far east/i.test(g("series"))) out.series = "far-east"; else if (/euro/i.test(g("series"))) out.series = "euros";
      if (/\b(best|outstanding|most|award|mvp)\b/i.test(event)) out.kind = "award";
      return out;
    });
  }
  const out: Draft[] = []; let event: string | null = null, division: Division | null = null, gender = "";
  const named = (e: string) => { const c = cleanEvent(e); return gender && !/^(boys|girls|mixed)/i.test(c) ? `${gender} ${/^\d/.test(c) ? c : c.charAt(0).toLowerCase() + c.slice(1)}` : c; };
  const push = (raw: string, body: string, place: number | null, ev: string | null) => { const e = entry(body); if (e) out.push({ raw, ...e, place, division, event: ev }); };
  const places = (raw: string, body: string, ev: string | null) => {
    const bits = body.split(/;\s*/).map((b) => /^T?-?(\d{1,3})(?:st|nd|rd|th)?[.,):]\s*(.+)$|^T?-?(\d{1,2})(?:st|nd|rd|th)?\s+(.+)$/i.exec(b.trim())).filter((m): m is RegExpExecArray => !!m && (!!m[2] || !!schoolFromText(entry(m[4])?.school ?? "")));
    for (const m of bits) push(raw, m[2] ?? m[4], +(m[1] ?? m[3]), ev); return bits.length > 0;
  };
  for (const raw of lines) {
    let line = raw.replace(/^[•*·–-]\s+/, ""), m = /^div(?:ision)?\.?\s*(I{1,3}|[123])\b[:.,]?\s*(.*)$/i.exec(line);
    if (m) { division = toDivision(m[1]); event = null; line = m[2]; if (!line) continue; }
    if (/^(boys|girls)('?s?'?)?:?$/i.test(line)) { gender = cleanEvent(line); event = gender; continue; }
    if (/^(final )?team (standings|scores?|results|totals)\b[^:]*:?$/i.test(line)) { event = null; continue; }
    if ((m = /^(?:(boys|girls)\s+)?(\d{2,3})\s?-?(?:lbs?\.?|pounds?)?\s*:\s*(.+)$/i.exec(line)) && +m[2] >= 75) {
      const ev = named(`${m[1] ? m[1] + " " : ""}${m[2]} lb`), [win, lose] = m[3].split(/,?\s+(?:def\.?|defeated|dec\.?|pinned|beat)\s+/i);
      if (places(raw, m[3], ev)) continue;
      if (!lose) { push(raw, win, 1, ev); continue; }
      // The loser gets a row, not a mention in the winner's note: notes are public and names may not be.
      const l = lose.split(/,\s*/), how = l.slice(2).join(", ") || null; push(raw, win, 1, ev); out[out.length - 1].note = how; push(raw, l.slice(0, 2).join(", "), 2, ev); continue;
    }
    if ((m = /^([^:;]{2,60}):\s*(T?-?1(?:st)?[.,)]?\s+.+)$/i.exec(line)) && places(raw, m[2], named(m[1]))) continue;
    if (places(raw, line, event)) continue;
    if ((m = /^([^:]{3,60}?)(?::| [-–] )\s*(.+)$/.exec(line)) && !/^https?$/i.test(m[1])) {
      const e = entry(m[2]); if (e && (e.school || e.name)) { const ev = named(m[1]), timed = activities.some((x) => ruleFor(x.id, ev)); out.push({ raw, ...e, place: timed ? 1 : null, division, event: ev, kind: timed ? e.kind : "award" }); continue; }
    }
    if (line.length < 60 && /[a-z]/i.test(line)) event = named(line);
  }
  return out;
}

// Words shared by both halves of the service --------------------------------------------------------
export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
/** An activity mid-sentence: "wrestling", but still "Model UN". */
export const lowName = (id: string) => activityOf(id).name.replace(/^[A-Z](?=[a-z])(?!odel UN)/, (c) => c.toLowerCase());
export const compName = (r: { series: Series | null; activity: string; year: number }) => `${r.series ? seriesName[r.series] : "School record,"} ${lowName(r.activity)}, ${r.year}`;
export const schoolName = (r: Pick<Result, "school" | "school_text">) => schoolById(r.school)?.short ?? r.school_text ?? r.school ?? "";
export const describe = (r: Pick<Result, "series" | "activity" | "year"> & Partial<Result>) => [compName(r) + (r.division ? `, Division ${r.division}` : ""), r.event, r.place && ordinal(r.place), schoolName({ school: r.school ?? null, school_text: r.school_text }), r.name, r.mark].filter(Boolean).join(", ");
export type Waiting = Partial<Result> & { type: "result" | "claim" | "name" | "file"; id: string; who: string | null; who_school?: string | null; who_class?: number | null; path?: string | null; why?: string | null; holder?: string | null; checks?: string[] | null };
/** One line of the moderators' queue. The id says which kind it is, so decide() can tell them apart. */
export function queueLine(w: Waiting, link?: string) {
  const r = w as Result, who = [w.who ?? "A former member", w.who_school, w.who_class].filter(Boolean).join(", "), id = `${w.type}:${w.id}`;
  if (w.type === "result") return { id, type: "result" as const, title: describe(r), detail: [`From ${who}.`, r.note && `Note: ${r.note}.`, w.checks?.length ? `Check: ${w.checks.join(". ")}.` : "Our checks found nothing wrong.", /^https?:/.test(r.src) ? "" : `Source: ${r.src}`].filter(Boolean).join(" "), link: /^https?:/.test(r.src) ? r.src : undefined };
  if (w.type === "claim") return { id, type: "claim" as const, title: `${who} says this is theirs`, detail: describe(r) + "." + (w.holder ? ` ${w.holder} has it now. Saying yes moves it.` : "") };
  if (w.type === "name") return { id, type: "claim" as const, title: "Take a name off the archive", detail: `${describe(r)}. Asked by ${who}.${w.why ? ` “${w.why}”` : ""}` };
  return { id, type: "result" as const, title: `A file of results from ${who}`, detail: "Read it, add what it says from the archive page, then clear it here. The file is deleted either way.", link };
}
/** What can be uploaded for a moderator to read. Tables and text are read in the browser instead. */
export function checkFile(f: { type: string; size: number }) {
  if (!["application/pdf", "image/jpeg", "image/png"].includes(f.type)) throw new Error("Send a PDF, JPG or PNG. Tables can be .csv or .txt.");
  if (f.size > 10485760) throw new Error("That file is over 10 MB.");
}
