// What two people really have in common, and the words built from it. Pure: the composer, the preview and the server all call this,
// so what a member sees before sending is what lands in the other person's inbox.
// Pass in only what the viewer may see. Everything said here comes from the two profiles or the archive. Nothing is guessed.
import map from "@/data/map.json";
import { baseById, regionName, shortName } from "@/data/bases";
import { leadSchool, schoolFromText, type SchoolRow } from "@/data/schools";
import { org } from "./config";
import { claimants, compName, type ArchiveRow } from "./archive";
import type { Api, Channel, Connection, Contact, Kind, Member, Stop, Tie } from "./types";

export type Person = Pick<Member, "slug" | "full_name" | "role" | "school" | "class_year" | "stops" | "topics" | "area">;
/** results: the archive, for teams. after: topics the viewer said they want help with. */
export type Extra = { results?: ArchiveRow[]; after?: string[]; year?: number };

const areas = map.areas as Record<string, { name: string }>;
export const first = (name: string) => name.trim().split(/\s+/)[0];
const nick = (s: SchoolRow) => s.short.replace(/ (ES|IS|PS|MS|HS|MHS|EMS|EHS)$/, "");
const schoolOf = (p: Person) => (p.school ? schoolFromText(p.school) : undefined);
const sameSchool = (a: Person, b: Person) => { const x = schoolOf(a), y = schoolOf(b); return x && x.id === y?.id ? x : undefined; };
/** School first, base second: the high school is the name people know. */
const place = (id: string, said?: string) => { const b = baseById(id); if (!b) return null; const s = leadSchool(b); return shortName(b) + (s && s.level !== "elementary" && s.level !== "middle" && s.id !== said ? ` (${s.short})` : ""); };
const span = (a: number, b: number) => (a === b ? `in ${a}` : `from ${a} to ${b}`);
/** Years both were at a base. No "to" means they're still there. */
function shared(a: Stop[], b: Stop[], now: number): [number, number] | null {
  let best: [number, number] | null = null;
  for (const x of a) for (const y of b) if (x.from && y.from) { const s = Math.max(x.from, y.from), e = Math.min(x.to ?? now, y.to ?? now); if (s <= e && (!best || e - s > best[1] - best[0])) best = [s, e]; }
  return best;
}
const event = (r: ArchiveRow) => `${r.year} ${compName(r).replace(/, \d{4}$/, "")}`;

export function ties(me: Person, them: Person, extra: Extra = {}): Tie[] {
  const out: Tie[] = [], now = extra.year ?? new Date().getFullYear(), school = sameSchool(me, them), mine = me.stops ?? [], theirs = them.stops ?? [];
  if (school) {
    const a = me.class_year, b = them.class_year, staff = me.role === "educator" || them.role === "educator";
    out.push({ kind: "school", weight: 80 + (a && b ? Math.max(0, 9 - Math.abs(a - b)) : 0), text: staff ? `You’re both part of ${school.short}` : a && a === b ? `You’re both ${school.short}, class of ${a}` : `You both went to ${school.short}` + (a && b ? `, classes of ${Math.min(a, b)} and ${Math.max(a, b)}` : "") });
  }
  const met = new Set<string>();
  for (const id of new Set(mine.map((s) => s.base))) {
    const a = mine.filter((s) => s.base === id), b = theirs.filter((s) => s.base === id), name = place(id, school?.id); if (!b.length || !name) continue;
    met.add(baseById(id)!.region);
    const yrs = shared(a, b, now), dated = [...a, ...b].every((s) => s.from);
    out.push(yrs ? { kind: "overlap", weight: 100 + Math.min(9, yrs[1] - yrs[0]), text: `You were both in ${name} ${span(...yrs)}` } : { kind: "base", weight: 60, text: `You’ve both lived in ${name}${dated ? ", in different years" : ""}` });
  }
  const has = (slug: string) => (extra.results ?? []).filter((r) => r.series && r.state === "approved" && claimants(r).some((p) => p.slug === slug)), a = has(me.slug), done = new Set<string>();
  if (a.length) for (const r of has(them.slug)) {
    const hit = a.find((x) => x.year === r.year && x.activity === r.activity && x.series === r.series); if (!hit || done.has(event(r))) continue; done.add(event(r));
    out.push({ kind: "team", weight: 50, text: hit.school && hit.school === r.school ? `You were both at ${event(r)} for ${schoolFromText(r.school)?.short ?? "the same school"}` : `You were both at ${event(r)}` });
  }
  for (const t of extra.after ?? []) if (them.topics.includes(t)) out.push({ kind: "topic", weight: 40, text: `${first(them.full_name)} can help with ${lower(t)}` });
  if (me.area && me.area !== "ZZ" && me.area === them.area && areas[me.area]) out.push({ kind: "area", weight: 20, text: `You both live in ${areas[me.area].name} now` });
  for (const r of ["europe", "pacific"] as const) if (!met.has(r) && [mine, theirs].every((l) => l.some((s) => baseById(s.base)?.region === r))) out.push({ kind: "region", weight: 10, text: `You’ve both lived in ${r === "pacific" ? "the " : ""}${regionName[r]}` });
  return out.sort((x, y) => y.weight - x.weight);
}
const lower = (t: string) => t[0].toLowerCase() + t.slice(1);
export const warmth = (t: Tie[]) => t.reduce((n, x) => n + x.weight, 0);

const you = (t: string) => t.replace(/^You were both/, "we were both").replace(/^You’ve both/, "we’ve both").replace(/^You’re both/, "we’re both").replace(/^You both/, "we both");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** The subject and first lines. A minor's school, bases and last name are left out: an adult gets those only if the student types them. */
export function intro(me: Person, them: Person, list: Tie[], kind: Kind, opt: { minor?: boolean; after?: string } = {}): { subject: string; opening: string } {
  const hi = `Hi ${first(them.full_name)},`, my = schoolOf(me), about = opt.after ? lower(opt.after) : "";
  const ask = kind === "mentor" ? (about ? `Could I ask you about ${about}?` : "Could I ask you something?") : kind === "speak" ? "Would you talk to our students, in person or by video?" : "I’d like to connect.";
  if (opt.minor) return { subject: `${first(me.full_name)}, a DoDEA student, has a question for you`, opening: `${hi}\n\nI’m ${first(me.full_name)}, a student at a DoDEA school. ${ask}` };
  const school = sameSchool(me, them), kids = school && me.role !== "educator" && them.role !== "educator", pick = (...k: Tie["kind"][]) => list.find((t) => k.includes(t.kind));
  const met = pick("overlap"), base = pick("base"), best = met ?? pick("school") ?? base ?? pick("team", "area", "region");
  const who = `I’m ${me.full_name}${me.role === "educator" ? ", and I work for DoDEA" : my && !kids ? `, ${my.short}${me.class_year ? ` class of ${me.class_year}` : ""}` : me.class_year ? `, class of ${me.class_year}` : ""}.`;
  const lead = kids ? `From one ${nick(school)} kid to another: ${met ? you(met.text) : me.class_year && them.class_year ? (me.class_year === them.class_year ? `we’re both class of ${me.class_year}` : `you were class of ${them.class_year}, I’m class of ${me.class_year}`) : "I went there too"}.` : best ? cap(you(best.text)) + "." : "";
  const title = kids ? `From one ${nick(school)} kid to another` : best && best.kind !== "team" ? cap(you(best.text)).replace(/ (from \d{4} to \d{4}|in \d{4}|, in different years)$|, in different years$/, "") : `Hello from ${me.full_name}${my ? `, ${my.short}` : ""}`;
  return { subject: title + (kind === "mentor" ? ": a question" : kind === "speak" ? ": would you talk to our students?" : ""), opening: [hi, "", [lead, kids && me.class_year && !met && them.class_year ? `I’m ${me.full_name}.` : who, ask].filter(Boolean).join(" ")].join("\n") };
}

// The email itself ------------------------------------------------------------------------------------
export type Letter = {
  /** As the reader may see them: first name only for anyone under 18. */
  from: string; about: string; to: string; subject: string; body: string; ties: string[];
  url: string; canReply: boolean; pending: boolean; minor: boolean;
};
export const about = (p: Person, minor: boolean) => (minor ? "Student under 18" : ["Verified member", p.role === "educator" ? "DoDEA staff" : "", [schoolOf(p)?.short ?? p.school, p.class_year].filter(Boolean).join(", class of ")].filter(Boolean).join(". "));
/** Everything the first email says, from the same facts wherever it is built. */
export function compose(a: Person, b: Person, o: { kind: Kind; body: string; results?: ArchiveRow[]; minor?: boolean; initial: boolean; url: string; canReply?: boolean; pending?: boolean; asker?: "a" | "b"; anyMinor?: boolean }): Letter {
  const [x, y] = o.asker === "b" ? [b, a] : [a, b], t = ties(a, b, { results: o.results }), minorAsked = !!o.anyMinor && (o.asker === "b" ? !o.minor : !!o.minor);
  const s = intro(x, y, t, o.kind, { minor: minorAsked }).subject;
  return { from: o.minor ? first(a.full_name) : a.full_name, about: about(a, !!o.minor), to: first(b.full_name), subject: (o.initial ? "" : "Re: ") + s, body: o.body, ties: o.initial && !o.anyMinor ? t.slice(0, 4).map((z) => z.text) : [], url: o.url, canReply: o.canReply ?? true, pending: o.pending ?? o.initial, minor: !!o.anyMinor };
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function render(l: Letter): { subject: string; text: string; html: string } {
  const n = first(l.from), how = l.canReply ? `Reply to this email and it goes to ${n}.${l.pending ? " Replying accepts the request." : ""} You won’t see each other’s address.` : `Answer ${n} on ${org.short}.`;
  const safe = l.minor ? "This conversation includes someone under 18. Moderators can read it. Please keep it in this thread." : "";
  const text = [`${l.from}\n${l.about}`, l.ties.length ? "What you share:\n" + l.ties.map((t) => "- " + t).join("\n") : "", l.body, how, safe, `The whole conversation: ${l.url}\nMute or block it there too.`, `${org.long}. Run by alumni, not part of DoDEA.`].filter(Boolean).join("\n\n") + "\n";
  const p = (s: string, css = "") => `<p style="margin:0 0 16px;${css}">${s}</p>`, soft = "font-size:14px;color:#5b4f6d;";
  const html = `<div style="max-width:560px;margin:0 auto;padding:24px;background:#ffffff;color:#1d132b;font:16px/1.55 'Public Sans',Helvetica,Arial,sans-serif;overflow-wrap:anywhere">`
    + p(`<strong style="font-size:18px">${esc(l.from)}</strong><br><span style="${soft}">${esc(l.about)}</span>`)
    + (l.ties.length ? `<div style="margin:0 0 20px;padding:14px 18px;background:#ffcb1f;color:#1d132b"><strong>What you share</strong><ul style="margin:6px 0 0;padding:0 0 0 20px;list-style:disc">${l.ties.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : "")
    + l.body.split(/\n{2,}/).map((s) => p(esc(s).replace(/\n/g, "<br>"))).join("")
    + `<div style="margin-top:24px;padding-top:16px;border-top:1px solid #d9cfe6">${p(esc(how), soft)}${safe ? p(esc(safe), soft) : ""}${p(`<a href="${esc(l.url)}" style="color:#43207c">See the whole conversation</a>, or mute or block it.`, soft)}${p(esc(org.long) + ". Run by alumni, not part of DoDEA.", soft + "margin:0;")}</div></div>`;
  return { subject: l.subject.replace(/[\r\n]+/g, " "), text, html };
}

// The parts of the contact feature that the shared Api has no name for. Both halves in lib/features implement all of it.
export type Reach = { via: Channel; linkedin: string | null };
export type Thread = { how: "muted" | "blocked" | null; vias: (Channel | "waiting")[] };
export type ContactApi = Pick<Api, "contact" | "setContact"> & {
  /** Finishes what setContact({ phone }) started, and turns texts on. */
  confirmPhone(code: string): Promise<void>;
  reach(slug: string): Promise<Reach | null>;
  threads(list: Connection[]): Promise<Record<string, Thread>>;
  mute(id: string, how: Thread["how"]): Promise<void>;
  /** Hands anything just written to the mail or text service now, not at the next sweep. Never throws. */
  deliver(): Promise<void>;
};
export const contactOf = (api: Api) => api as Api & ContactApi;
export const byWay: Record<Channel, string> = { email: "by email", sms: "by text", site: "on the site" };
/** One line on where a message will go. First contact is never a text. */
export function whereTo(name: string, via: Channel, initial: boolean, minor = false) {
  const v = via === "sms" && (initial || minor) ? "email" : via, n = first(name);
  return v === "site" ? `${n} will see this on the site.` : v === "sms" ? `Reaches ${n} by text. They can text back.` : `Reaches ${n} by email. They can just reply.`;
}
/** "+81 90-1234-5678" to "+819012345678". Numbers without a country code are read as American. */
export function phoneOf(s: string): string {
  const d = s.replace(/[^\d+]/g, ""), n = d.startsWith("+") ? d : d.length === 10 ? "+1" + d : d.length === 11 && d[0] === "1" ? "+" + d : "";
  if (!/^\+[1-9]\d{7,14}$/.test(n)) throw new Error("Start with + and the country code, like +1 or +81.");
  return n;
}
export const noContact: Contact = { via: "email", phone: null, phone_ok: false, linkedin_ok: true };
