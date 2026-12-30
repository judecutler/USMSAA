// In-memory version of the whole service, for previews and for running the repo with no accounts set up.
// It applies the same privacy rules as the database, so what you see here is what each kind of person would see.
import type { Api, Basics, Connection, Me, Member, Post, QueueItem, Report } from "./types";
import { members as seed, sampleAreas, samplePosts, sampleReports } from "@/data/sample";
import { scholarships } from "@/data/scholarships";
import { news } from "@/data/news";
import { histories } from "@/data/history";
import { adultOn, isAdult, isSchoolEmail } from "./config";
import type { DemoCtx } from "./features/ctx";
import { vouchDemo } from "./features/vouch.demo";
import { contactDemo } from "./features/contact.demo";
import { archiveDemo } from "./features/archive.demo";
import { fixesDemo } from "./features/fixes.demo";
import { hoursDemo } from "./features/hours.demo";

export type Persona = "visitor" | "alum" | "student" | "staff" | "moderator";
export const personas: Record<Persona, string> = { visitor: "Visitor, signed out", alum: "Verified alum", student: "Student under 18", staff: "DoDEA staff", moderator: "Moderator" };
const blank: Member = { slug: "you", full_name: "", role: "alum", career: [], education: [], open_to: [], topics: [], visibility: "private", stops: [], fun_facts: [], area: null };
const asMe = (m: Member, x: Partial<Me> = {}): Me => ({ ...structuredClone(m), verified: "verified", adult_on: "2000-01-01", moderator: false, ...x });

/** The directory view, in TypeScript. Tested against the same rules as the SQL. */
export function project(m: Member, viewer: Me | null): Member | null {
  if (viewer?.slug === m.slug) return m;
  const verified = viewer?.verified === "verified";
  if (m.visibility === "private" && !verified) return null;
  return verified ? m : { ...m, stops: null, fun_facts: null, area: null };
}

// Kept outside the session so a code made as the moderator works after switching person.
const overrides = new Map<string, boolean>([["DEMO24681357", false]]);
const norm = (c: string) => c.toUpperCase().replace(/[^0-9A-Z]/g, "");
export function demoApi(persona: Persona = "visitor"): Api {
  const all = structuredClone(seed), posts: Post[] = [...histories, ...samplePosts].map((p) => ({ ...p })), reports: Report[] = structuredClone(sampleReports);
  let me: Me | null = null, conns: Connection[] = [], code = "", pending = "", n = 0;
  const list = structuredClone(scholarships);
  const id = () => "d" + ++n, by = (s: string) => all.find((m) => m.slug === s)!;
  const queue: QueueItem[] = [
    { id: "q1", type: "verification", title: "Sample: M. Castellano, Wagner High 1987", detail: "Method: other. “Clark was evacuated for Pinatubo and my records went with it. I have my yearbook, my dad's orders to Clark and a report card in his name.”" },
    { id: "q2", type: "verification", title: "Sample: K. Adeyemi, Humphreys High 2024", detail: "Method: transcript, 1 file." },
    { id: "q3", type: "post", title: "Memory: The night the gym flooded (Rota)", detail: "“We finished the game anyway.”" },
  ];
  if (persona === "alum") {
    me = asMe(by("jordan-ellis"));
    conns = [{ id: "c1", kind: "mentor", state: "pending", outgoing: false, name: "Maya", slug: null, minor: true, messages: [{ mine: false, body: "Hi, I'm a junior at E.J. King and I want to work with data. Could I ask how you got from Sasebo to your job?", at: "Yesterday" }] },
      { id: "c2", kind: "speak", state: "accepted", outgoing: false, name: "Carol Whitaker", slug: "carol-whitaker", minor: false, messages: [{ mine: false, body: "We're looking for a graduation speaker in June. Would you consider it?", at: "Dec 18" }, { mine: true, body: "I'd love to. Tell me about the class.", at: "Dec 19" }] },
      { id: "c3", kind: "mentor", state: "accepted", outgoing: false, name: "Eli", slug: null, minor: true, messages: [{ mine: false, body: "Hi, I'm a senior at E.J. King. I got into two state schools and I don't know how residency works when my dad has orders. Can you help?", at: "Dec 5" }, { mine: true, body: "Yes, and it's less scary than it sounds. Start with where your parent files taxes.", at: "Dec 5" }, { mine: false, body: "We went through the forms and it worked. In-state tuition! Thank you.", at: "Dec 21" }] }];
  }
  if (persona === "student") me = asMe({ ...blank, full_name: "Maya Thompson", role: "student", school: "E.J. King Middle High", class_year: 2028, stops: [{ base: "fort-stewart", from: 2016, to: 2020 }, { base: "sasebo", from: 2020 }] }, { adult_on: "2028-03-01" });
  if (persona === "staff") me = asMe(by("carol-whitaker"));
  if (persona === "moderator") me = asMe({ ...blank, full_name: "Site moderator", slug: "moderator" }, { moderator: true });
  const need = () => { if (!me) throw new Error("Sign in first."); return me; };
  const verified = () => { if (need().verified !== "verified") throw new Error("Verify your account first."); return me!; };

  const ctx: DemoCtx = { persona, me: () => me, need, verified, all, queue, id, scholarships: list };
  const feature = { ...vouchDemo(ctx), ...contactDemo(ctx), ...archiveDemo(ctx), ...fixesDemo(ctx), ...hoursDemo(ctx, () => conns) };

  // Queue items that belong to a feature are finished by that feature.
  const decideFeature = async (q: QueueItem, ok: boolean) => { for (const f of [archiveDemo.decide, fixesDemo.decide]) await f?.(ctx, q, ok); };
  void pending;
  return {
    ...feature,
    demo: true,
    me: async () => me && structuredClone(me),
    async start(email) { pending = email; },
    async finish(email, c) {
      if (c.trim() !== "135790") throw new Error("That code doesn't match. In this preview the code is 135790.");
      if (/^jordan@/i.test(email)) { me = asMe(by("jordan-ellis")); return "back"; }
      me = asMe(blank, { verified: "unverified", adult_on: null }); return "new";
    },
    async oauth() { throw new Error("This works once the site is connected to its database. In this preview, use an email address."); },
    async basics(b: Basics) { const m = need(); m.adult_on = adultOn(b.birth); Object.assign(m, { full_name: b.full_name, role: b.role, school: b.school ?? null, class_year: b.class_year ?? null }); if (b.override && overrides.has(norm(b.override))) await this.redeem(b.override); },
    async signOut() { me = null; conns = []; },
    async deleteAccount(sure) { const m = need(); if (sure !== "delete") throw new Error("Type delete to confirm."); const i = all.findIndex((x) => x.slug === m.slug); if (i >= 0) all.splice(i, 1); me = null; conns = []; },
    async save(p) {
      const { verified: _v, moderator: _m, adult_on, slug: _s, asked_name: _a, ...rest } = p, m = need(), asks = m.verified === "verified" && rest.full_name && rest.full_name !== m.full_name;
      m.asked_name = asks ? rest.full_name! : null; if (asks) delete rest.full_name; Object.assign(m, rest); // as in 0009
      if (!me!.adult_on && adult_on) me!.adult_on = adult_on;
      if (!isAdult(me!.adult_on)) me!.visibility = "private";
      const i = all.findIndex((m) => m.slug === me!.slug); if (i >= 0) all[i] = structuredClone(me!);
    },
    members: async () => all.map((m) => project(m, me)).filter((m): m is Member => !!m),
    async member(s) { const m = all.find((x) => x.slug === s); return m ? project(m, me) : null; },
    areas: async () => sampleAreas,
    async request(slug, kind, body) {
      const m = verified(), t = by(slug);
      if (!isAdult(m.adult_on) && !(kind === "mentor" && t.open_to.includes("mentoring"))) throw new Error("Members under 18 can only ask people who offer mentoring.");
      if (conns.some((c) => c.slug === slug)) throw new Error("You already have a conversation with them.");
      conns.unshift({ id: id(), kind, state: "pending", outgoing: true, name: t.full_name, slug, minor: false, messages: [{ mine: true, body, at: "Just now" }] });
    },
    connections: async () => structuredClone(conns),
    async answer(cid, ok) { conns.find((c) => c.id === cid)!.state = ok ? "accepted" : "declined"; },
    async send(cid, body) { conns.find((c) => c.id === cid)!.messages.push({ mine: true, body, at: "Just now" }); },
    async emailCode(e) { need(); if (!isSchoolEmail(e)) throw new Error("Use an address ending in dodea.edu or student.dodea.edu."); code = "246810"; },
    async confirmCode(c) { if (!code || c.trim() !== code) throw new Error("That code doesn't match. In this preview the code is 246810."); need().verified = "verified"; },
    async redeem(c) { const m = need(), k = norm(c), birth = overrides.get(k); if (birth === undefined) throw new Error("That code is wrong, used or expired. Ask the moderator for a new one."); overrides.delete(k); m.verified = "verified"; if (birth) { m.adult_on = null; m.visibility = "private"; } },
    async makeOverride(_why, birth) { if (!me?.moderator) throw new Error("Moderators only."); const k = crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase(); overrides.set(k, birth); return k.replace(/(.{4})(?=.)/g, "$1-"); },
    async verify(method, note, file) { need().verified = "pending"; queue.unshift({ id: id(), type: "verification", title: me!.full_name + (me!.school ? ", " + me!.school : ""), detail: `Method: ${method.replace("_", " ")}. ${note}${file ? " 1 file." : ""}` }); },
    scholarships: async () => structuredClone(list),
    reports: async () => structuredClone(reports),
    async report(r) { need(); reports.unshift({ ...r, id: id(), found_by: "member", state: "new", created_at: new Date().toISOString().slice(0, 10) }); queue.unshift({ id: reports[0].id, type: "report", title: r.name, detail: r.detail || r.problem, link: r.url }); },
    posts: async () => posts.filter((p) => p.state === "approved" && (p.kind === "history" || me?.verified === "verified")),
    async addPost(p) { verified(); const x: Post = { ...p, id: id(), state: "pending" }; posts.unshift(x); queue.unshift({ id: x.id, type: "post", title: `${p.kind}: ${p.title}`, detail: p.body }); },
    news: async () => news,
    async flag(slug, reason) { need(); queue.unshift({ id: id(), type: "flag", title: "Profile reported: " + slug, detail: reason }); },
    queue: async () => (me?.moderator ? structuredClone(queue) : []),
    async decide(q, ok) {
      queue.splice(queue.findIndex((x) => x.id === q.id), 1);
      const p = posts.find((x) => x.id === q.id), r = reports.find((x) => x.id === q.id);
      if (p) p.state = ok ? "approved" : "rejected"; if (r) r.state = ok ? "confirmed" : "dismissed";
      await decideFeature(q, ok);
    },
  };
}
