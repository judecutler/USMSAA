// The rules for member corrections, with no I/O. The demo and the tests run this file; supabase/migrations/0007_fixes.sql says the same in SQL.
import type { Fix, FixKind, Level, Overseas, QueueItem, Scholarship } from "./types";
import { cleanEvent } from "./archive";
import { schoolById, schoolFromText } from "@/data/schools";

export const levelOrder: Level[] = ["9", "10", "11", "12", "college", "grad"];
export const overseasText: Record<Overseas, string> = { yes: "Open overseas", some: "Some overseas families", unclear: "Rules don’t say", no: "Shuts out overseas" };
export const fields: Record<FixKind, Record<string, string>> = {
  scholarship: { deadline: "deadline", amount: "amount", who: "who can apply", levels: "grade levels", overseas: "overseas rule", url: "link" },
  result: { mark: "mark", year: "year", place: "place", event: "event", name: "name", school: "school" },
};
const max: Record<string, number> = { amount: 120, who: 300, mark: 40, event: 80, name: 80 };

// Dates as people write them ------------------------------------------------------------------------
const MON = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DATES = new RegExp(`\\b(?<ma>${MON})\\b\\.?\\s*(?<da>\\d{1,2})(?:st|nd|rd|th)?(?![\\d:/])(?:,?\\s*(?<ya>(?:19|20)\\d\\d)\\b)?|(?<![\\d/.:$,-])(?<db>\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?<mb>${MON})\\b\\.?(?:,?\\s*(?<yb>(?:19|20)\\d\\d)\\b)?|(?<![\\d/.-])(?<yc>20\\d\\d)-(?<mc>\\d\\d)-(?<dc>\\d\\d)(?!\\d)|(?<![\\d/.-])(?<md>\\d{1,2})(?<sep>[/-])(?<dd>\\d{1,2})\\k<sep>(?<yd>20\\d\\d|\\d\\d)(?![\\d/-])`, "gi");
export type Seen = { m: number; d: number; y: number | null; from: number; to: number };
export function datesIn(text: string): Seen[] {
  return [...text.matchAll(DATES)].flatMap((x) => {
    const g = x.groups!, mon = g.ma ?? g.mb; let m = mon ? "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(mon.slice(0, 3).toLowerCase()) / 3 + 1 : +(g.mc ?? g.md), d = +(g.da ?? g.db ?? g.dc ?? g.dd); const y = g.ya ?? g.yb ?? g.yc ?? g.yd;
    if (m > 12 && d <= 12 && g.md) [m, d] = [d, m]; // 31/1/2027 can only be day first
    return mon === "may" /* the verb */ || m < 1 || m > 12 || d < 1 || d > 31 ? [] : [{ m, d, y: y ? +(y.length === 2 ? "20" + y : y) : null, from: x.index, to: x.index + x[0].length }];
  });
}
const iso = (t: number) => new Date(t).toISOString().slice(0, 10), DAY = 864e5;

/** One spelling per value, so that people who mean the same thing count together. Throws with a sentence a person can act on. */
export function normalise(field: string, raw: string, now = new Date()): string {
  const v = raw.normalize("NFC").replace(/\s+/g, " ").trim(), year = now.getUTCFullYear();
  if (!v) throw new Error("Type what it should say.");
  if (field === "deadline") {
    const [x, more] = datesIn(v), t = x?.y ? Date.UTC(x.y, x.m - 1, x.d) : NaN;
    if (!x?.y || more || new Date(t).getUTCDate() !== x.d) throw new Error("Pick a full date.");
    const lo = new Date(now), hi = new Date(now); lo.setUTCFullYear(year - 2); hi.setUTCFullYear(year + 2);
    if (iso(t) < iso(+lo) || iso(t) > iso(+hi)) throw new Error("Pick a date within two years of today.");
    return iso(t);
  }
  if (field === "levels") {
    const l = v.toLowerCase().split(/\s*,\s*/), ok = levelOrder.filter((x) => l.includes(x));
    if (!ok.length || l.some((x) => !levelOrder.includes(x as Level))) throw new Error("Pick at least one year.");
    return ok.join(",");
  }
  if (field === "overseas") { if (!Object.hasOwn(overseasText, v)) throw new Error("Pick one of the four answers."); return v; }
  if (field === "url") { let u: URL | null = null; try { u = new URL(v); } catch { /* said below */ } if (u?.protocol !== "https:" || v.length > 500) throw new Error("Paste the full link, starting with https://"); return u.href; }
  if (field === "year") { if (!/^\d{4}$/.test(v) || +v < 1946 || +v > year) throw new Error(`Type a year from 1946 to ${year}.`); return v; }
  if (field === "place") { const n = +v.replace(/(st|nd|rd|th)$/i, ""); if (!Number.isInteger(n) || n < 1 || n > 500) throw new Error("Type the place as a number."); return String(n); }
  if (field === "school") { const s = schoolById(v) ?? schoolFromText(v); if (!s) throw new Error("Pick a school from the list."); return s.id; }
  if (!max[field]) throw new Error("That can’t be corrected here.");
  if (v.length > max[field]) throw new Error(`Keep it under ${max[field]} characters.`);
  if (LINK.test(v)) throw new Error("Leave out links and email addresses.");
  if (field === "name" && !/^[\p{L}\p{M}][\p{L}\p{M}.,'’ -]+$/u.test(v)) throw new Error("Type the name in letters.");
  if (field === "event") return cleanEvent(v);
  if (field === "amount") return v.replace(/^\d[\d,]*$/, (n) => "$" + n).replace(/\$\s*(\d[\d,]*)/g, (_, n: string) => "$" + (+n.replace(/,/g, "")).toLocaleString("en-US"));
  return v;
}
/** Text that points somewhere could be a trap, so it is refused in every field but the link, which only a moderator can change. */
const LINK = /:\/\/|www\.|@|[a-z0-9-]\.(com|org|net|info|io|co|me|ru|cn|xyz|link|site|online|top|app|gov|edu|mil)(?![a-z])/i;

/** The value as people read it. */
export function show(field: string, v: string | null, near?: string | null): string {
  if (v === null || v === "") return field === "deadline" ? "no date" : "nothing";
  if (field === "deadline") { const [y, m, d] = v.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(near && near.slice(0, 4) === v.slice(0, 4) ? {} : { year: "numeric" }) }); }
  if (field === "levels") { const l = v.split(","), hs = l.filter((x) => +x), rest = l.filter((x) => !+x).map((x) => (x === "grad" ? "grad school" : x)); return [hs.length ? `grade${hs.length > 1 ? "s" : ""} ${hs.join(", ")}` : "", ...rest].filter(Boolean).join(", "); }
  if (field === "overseas") return overseasText[v as Overseas] ?? v;
  if (field === "school") return schoolById(v)?.name ?? v;
  if (field === "place") return v + (/1\d$/.test(v) ? "th" : { 1: "st", 2: "nd", 3: "rd" }[v.slice(-1)] ?? "th");
  return v;
}
export const valueOf = (s: Scholarship, field: string): string | null => (field === "levels" ? levelOrder.filter((l) => s.levels.includes(l)).join(",") || null : (s[field as "deadline"] ?? null));

// The decision --------------------------------------------------------------------------------------
export type Vote = { who: string; at: string; verified: string | null; joined: string; vouchers?: string[] };
export type Verdict = NonNullable<Fix["bot"]>;
const HOUR = 36e5;
/** accounts: how many votes count. people: how many separate people that is. Accounts that share a voucher, or joined within the same hour, are one. */
export function tally(votes: Vote[], now = new Date()): { accounts: number; people: number } {
  const t = +now, ok = [...new Map(votes.map((v) => [v.who, v])).values()].filter((v) => t - +new Date(v.at) <= 30 * DAY && v.verified && t - +new Date(v.verified) >= 7 * DAY);
  const tied = (a: Vote, b: Vote) => Math.abs(+new Date(a.joined) - +new Date(b.joined)) <= HOUR || !!a.vouchers?.some((x) => b.vouchers?.includes(x));
  let people = 0; const left = new Set(ok);
  for (const first of ok) { if (!left.delete(first)) continue; people++; const go = [first]; while (go.length) { const a = go.pop()!; for (const b of left) if (tied(a, b)) { left.delete(b); go.push(b); } } }
  return { accounts: ok.length, people };
}
/** Changed, then changed back within 14 days: people disagree, so from then on a moderator decides. */
export const flipped = (log: { before: string | null; after: string | null; at: string }[]) => log.some((a) => log.some((b) => +new Date(b.at) > +new Date(a.at) && +new Date(b.at) - +new Date(a.at) <= 14 * DAY && b.after === a.before && b.before === a.after));
/** Results name real people. A different name, or an earlier year that would make a hidden name public, needs a person to look. */
export function delicate(field: string, current: string | null, proposed: string, row: { name?: string | null; claimed?: boolean; recent?: boolean } = {}): boolean {
  const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{M}]+/u).filter((w) => w.length > 1);
  if (field === "name") return !current || !!row.claimed || !!row.recent || !words(proposed).some((w) => words(current).includes(w));
  return field === "year" && !!row.name && (!current || +proposed < +current);
}
/** hold: something outside the votes says a moderator must decide (a flip-flop, a moderator's recent no, or a delicate change). */
export function decide({ field, votes, bot, current, proposed, hold = false, now = new Date() }: { field?: string; votes: Vote[]; bot: Fix["bot"]; current: string | null; proposed: string; hold?: boolean; now?: Date }): { state: Fix["state"]; votes: number; need: number } {
  const { accounts, people: n } = tally(votes, now), need = bot === "agrees" ? 2 : 3;
  if (current === proposed) return { state: "rejected", votes: n, need };
  if (hold || field === "url" || bot === "disagrees") return { state: n ? "review" : "open", votes: n, need };
  // Enough accounts but too few separate people: neither apply it nor leave it stuck.
  return { state: n >= need ? "applied" : accounts >= need ? "review" : "open", votes: n, need };
}

/** What a moderator reads. The link is always the program's own page, never one a member sent. */
export const queueItem = (id: string, f: Pick<Fix, "kind" | "field" | "value" | "votes" | "bot">, label: string, now: string | null, link: string | null, sources: string[] = []): QueueItem => ({
  id, type: "fix", title: `${label}: ${fields[f.kind][f.field]}`, link: link ?? undefined,
  detail: [`Now “${show(f.field, now)}”. ${f.votes} member${f.votes === 1 ? " says" : "s say"} “${show(f.field, f.value)}”.`, f.bot === "disagrees" ? "The program’s page still has what we have." : f.bot === "agrees" ? "The program’s page has the new value." : "", sources.length ? `They saw it at ${sources.join(" and ")}` : ""].filter(Boolean).join(" "),
});
