// Every school as its own thing, derived from the community list so the two can't disagree.
import { bases, baseById, type Base } from "./bases";
export type SchoolLevel = "elementary" | "middle" | "high" | "unit";
export type SchoolRow = { id: string; name: string; short: string; base: string; level: SchoolLevel; closed: boolean };
export const slugify = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\./g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const clean = (s: string) => s.replace(/ \(now.*/, "");
const shorten = (s: string) => s.replace(/Elementary Middle$/, "EMS").replace(/Elementary High$/, "EHS").replace(/Middle High$/, "MHS").replace(/Elementary$/, "ES").replace(/Intermediate$/, "IS").replace(/Primary$/, "PS").replace(/Middle$/, "MS").replace(/High$/, "HS");
const levelOf = (s: string): SchoolLevel => (/High$/.test(s) ? "high" : /School$/.test(s) ? "unit" : /Middle$/.test(s) ? "middle" : "elementary");
const rank: Record<SchoolLevel, number> = { high: 0, unit: 1, middle: 2, elementary: 3 };
export const schools: SchoolRow[] = bases.flatMap((b) => b.schools.map((s) => { const name = clean(s); return { id: slugify(name), name, short: shorten(name), base: b.id, level: levelOf(name), closed: b.closed }; }));
export const schoolById = (id: string | null | undefined) => schools.find((s) => s.id === id);
/** High schools first: that's the name people know. */
export const schoolsAt = (base: string) => schools.filter((s) => s.base === base).sort((a, b) => rank[a.level] - rank[b.level] || a.name.localeCompare(b.name));
export const leadSchool = (b: Base) => schoolsAt(b.id)[0];
/** Accepts a school id or a community id, so old links keep working. */
export const resolvePlace = (id: string): { base: Base; school: SchoolRow } | null => { const s = schoolById(id), b = baseById(s?.base ?? id); return b ? { base: b, school: s ?? leadSchool(b) } : null; };

/** The names newspapers use, mapped to our ids. High school unless the text says otherwise. */
const ALIAS: Record<string, string> = {
  "ej king": "ej-king-middle-high", "e j king": "ej-king-middle-high", king: "ej-king-middle-high", kinnick: "nile-c-kinnick-high", "nile c kinnick": "nile-c-kinnick-high", "yo-hi": "nile-c-kinnick-high", kubasaki: "kubasaki-high", kadena: "kadena-high", zama: "zama-middle-high", yokota: "yokota-middle-high", edgren: "edgren-middle-high", "robert d edgren": "edgren-middle-high", perry: "mc-perry-high", "mc perry": "mc-perry-high", "matthew c perry": "mc-perry-high", humphreys: "humphreys-high", osan: "osan-middle-high", daegu: "daegu-middle-high", taegu: "daegu-middle-high", guam: "guam-high", "guam high": "guam-high", "seoul american": "seoul-american-high", pusan: "pusan-american-school", wagner: "wagner-high", "george dewey": "george-dewey-high", dewey: "george-dewey-high",
  ramstein: "ramstein-high", kaiserslautern: "kaiserslautern-high", wiesbaden: "wiesbaden-high", stuttgart: "stuttgart-high", lakenheath: "lakenheath-high", vilseck: "vilseck-high", shape: "shape-high", vicenza: "vicenza-high", naples: "naples-middle-high", aviano: "aviano-middle-high", sigonella: "sigonella-middle-high", rota: "rota-middle-high", "david glasgow farragut": "rota-middle-high", spangdahlem: "spangdahlem-high", baumholder: "baumholder-middle-high", hohenfels: "hohenfels-middle-high", ansbach: "ansbach-middle-high", afnorth: "afnorth-middle-high", alconbury: "alconbury-middle-high", brussels: "brussels-unit-school", ankara: "ankara-elementary-high", bahrain: "bahrain-middle-high", heidelberg: "heidelberg-high", mannheim: "mannheim-high", bitburg: "bitburg-american-high", wurzburg: "wurzburg-american-high", hanau: "hanau-american-high", giessen: "giessen-american-high", bamberg: "bamberg-american-high", "london central": "london-central-high", incirlik: "incirlik-american-high", patch: "stuttgart-high", frankfurt: "frankfurt-american-high", munich: "munich-american-high", nurnberg: "nurnberg-american-high", berlin: "berlin-american-high", lajes: "lajes-high", keflavik: "at-mahan-high",
};
export function schoolFromText(t: string): SchoolRow | undefined {
  const k = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.’']/g, "").replace(/\b(american|middle|high|school|hs|mhs)\b/g, " ").replace(/\s+/g, " ").trim();
  const full = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.’']/g, "").replace(/\s+/g, " ").trim();
  return schoolById(slugify(t)) ?? schoolById(ALIAS[full] ?? ALIAS[k] ?? "") ?? schools.find((s) => s.level === "high" && slugify(s.name).startsWith(slugify(k) + "-"));
}
export const aliasTargets = Object.values(ALIAS);
