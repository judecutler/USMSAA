// What a profile still needs, worked out from the profile itself. Pure, so every number shown can be tested.
import { baseById, shortName } from "@/data/bases";
import { schoolFromText } from "@/data/schools";
import { isAdult } from "./config";
import type { Contact, Me, Member, Stop } from "./types";

/** Someone who signed in but never answered the three questions. */
export const unfinished = (me: Me) => !me.adult_on || me.full_name.trim().length < 2 || me.full_name === "New member";
/** Taps on the contact section count as choosing, since email is a fine answer and also the default. */
export const contactChosen = (c: Contact | null, touched = false) => touched || !!c && (c.via !== "email" || c.phone_ok || !!c.phone || !c.linkedin_ok);

/** anchor is the id of the field, or a path. waiting means it's in someone else's hands, so it's never "next". */
export type Step = { id: "school" | "stops" | "headline" | "verified" | "work" | "photo" | "topics" | "contact"; done: boolean; waiting?: boolean; label: string; anchor: string; brings: string; got: string };
type Around = { members?: Member[]; contactSet?: boolean; vouching?: boolean; year?: number };

const people = (n: number, one: string, many: string) => (n === 1 ? `1 member ${one}` : `${n} members ${many}`);
const same = (a?: string | null, b?: string | null) => !!a && !!b && (a === b || (schoolFromText(a)?.id ?? a) === (schoolFromText(b)?.id ?? b));
const overlap = (a: Stop, b: Stop, now: number) => a.base === b.base && !!a.from && !!b.from && a.from <= (b.to ?? now) && b.from <= (a.to ?? now);

export function steps(me: Me, { members = [], contactSet = false, vouching = false, year = new Date().getFullYear() }: Around = {}): Step[] {
  const others = members.filter((m) => m.slug !== me.slug), adult = isAdult(me.adult_on), staff = me.role === "educator", stops = (me.stops ?? []).filter((s) => s.base);
  const school = schoolFromText(me.school ?? ""), sName = school?.short ?? me.school ?? "", home = school && baseById(school.base);
  const mates = others.filter((m) => same(m.school, me.school)).length, there = home ? others.filter((m) => m.stops?.some((s) => s.base === home.id)).length : 0;
  // The stop where the most people were at the same time. Years are needed on both sides, so this is never a guess.
  const met = stops.map((s) => ({ s, n: others.filter((m) => m.stops?.some((x) => overlap(s, x, year))).length })).sort((a, b) => b.n - a.n)[0];
  const advice = others.filter((m) => m.open_to.includes("mentoring")), shared = me.topics.length ? advice.filter((m) => m.topics.some((t) => me.topics.includes(t))).length : 0;
  const all: Step[] = [
    { id: "school", done: !!me.school && (staff || !!me.class_year), label: !me.school ? "Add your school" : "Add your class year", anchor: me.school ? "a-class" : "a-school",
      brings: mates ? `${people(mates, "lists", "list")} ${sName}.` : "It’s the first thing people look for.", got: mates ? `${people(mates, "lists", "list")} ${sName} too.` : "That’s how schoolmates find you." },
    { id: "stops", done: stops.some((s) => s.from), label: stops[0] || home ? "Add your years in " + shortName(baseById(stops[0]?.base) ?? home!) : "Add where you lived", anchor: stops[0] ? "a-from" + me.stops!.indexOf(stops[0]) : "a-stops",
      brings: there ? `${people(there, "has", "have")} lived in ${shortName(home!)}.` : "Finds people who were there when you were.", got: met?.n ? `${people(met.n, "was", "were")} in ${shortName(baseById(met.s.base)!)} when you were.` : "That’s how people who were there find you." },
    { id: "headline", done: (me.headline ?? "").trim().length > 2, label: staff ? "Say what you do at school" : "Say what you do, in one line", anchor: "a-head", brings: "It’s the line under your name in search.", got: "That’s the line people see under your name." },
    { id: "verified", done: me.verified === "verified", waiting: me.verified === "pending" || vouching, label: adult ? "Show you went to a DoDEA school" : "Verify with your school email", anchor: "/account/verify",
      brings: adult ? "Two people who knew you can do it. Then you’re in search." : advice.length ? `Then you can ask for advice. ${people(advice.length, "offers", "offer")} it.` : "Then you can ask people who offer advice.", got: adult ? "You’re in search now." : "You can ask people for advice now." },
    { id: "work", done: me.career.some((c) => c.title || c.org) || me.education.some((e) => e.school), label: "Add a job or a college", anchor: me.role === "student" ? "a-college" : "a-work", brings: "Students look for people who went where they’re going.", got: "Students headed the same way look for this." },
    { id: "photo", done: !!(me.photo_url || me.linkedin), label: "Add your LinkedIn link", anchor: "a-li", brings: "So old friends can tell it’s you.", got: "Old friends can tell it’s you." },
    { id: "topics", done: me.topics.length > 0 || adult && me.open_to.length > 0, label: adult ? "Pick what you can help with" : "Pick what you want to know about", anchor: "a-topics",
      brings: advice.length ? `${people(advice.length, "offers", "offer")} advice${adult ? " so far" : ""}.` : adult ? "Students can ask you about it." : "Helps you find who to ask.", got: !adult && shared ? `${people(shared, "gives", "give")} advice on that.` : adult ? "Students look for people by topic." : "Now you know what to ask about." },
    { id: "contact", done: contactSet, label: "Choose how people reach you", anchor: "a-contact", brings: "So you don’t have to keep checking this site.", got: "Messages will reach you there." },
  ];
  // Nobody sees a card before 18, so the parts that only dress the card up are left out.
  return adult ? all : all.filter((s) => !["headline", "work", "photo"].includes(s.id));
}
export const nextStep = (l: Step[]) => l.find((s) => !s.done && !s.waiting);
