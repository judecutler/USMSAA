import type { Api, Member, Vouch } from "../types";
import type { DemoCtx } from "./ctx";
import { isAdult } from "../config";

export const fold = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.'’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Same answers as find_vouchers() in 0005_vouch.sql. */
export function matchVoucher(m: Member, q: string) {
  const k = fold(q), n = fold(m.full_name), w = n.split(" ");
  if (k.replace(/[^\p{L}]/gu, "").length < 3) return false;
  return m.visibility === "public" ? n.includes(k) || fold(m.school).includes(k) : k.includes(" ") && (k === n || k === `${w[0]} ${w.at(-1)}`);
}
/** How long an invented member takes to say yes. */
export const demoVouch = { wait: 2500 };
export function vouchDemo(ctx: DemoCtx): Pick<Api, "findVouchers" | "askVouch" | "vouches" | "answerVouch"> {
  const mine: (Vouch & { due: number; owner: string })[] = [], asked: Vouch[] = ctx.persona === "alum"
    ? [{ id: "v1", state: "asked", outgoing: false, name: "Sam Rivera", slug: null, school: "E.J. King Middle High", class_year: 2019, note: "We were both on the Perry bus for away games, 2016 to 2018." }] : [];
  const adult = () => { const m = ctx.need(); if (!isAdult(m.adult_on)) throw new Error("Members under 18 verify with a school email instead."); return m; };
  const settle = () => {
    const me = ctx.me(), out = mine.filter((v) => v.owner === me?.slug);
    for (const v of out) if (v.state === "asked" && Date.now() >= v.due) v.state = "yes";
    const yes = out.filter((v) => v.state === "yes");
    if (me && me.verified !== "verified" && yes.length >= 2) me.verified = "verified";
    const q = yes.length && ctx.queue.find((x) => x.type === "verification" && x.title.startsWith(me!.full_name) && !x.detail.startsWith("[Site check"));
    if (q) q.detail = `[Site check: ${yes.length} verified member(s) said yes: ${yes.map((v) => v.name).join(", ")}] ` + q.detail;
    return out;
  };
  return {
    async findVouchers(q) {
      const me = adult(), k = fold(q);
      return ctx.all.filter((m) => m.slug !== me.slug && matchVoucher(m, q))
        .sort((a, b) => +!fold(a.full_name).includes(k) - +!fold(b.full_name).includes(k) || +(a.school !== me.school) - +(b.school !== me.school) || a.full_name.localeCompare(b.full_name))
        .slice(0, 8).map(({ slug, full_name, school, class_year }) => ({ slug, full_name, school: school ?? null, class_year: class_year ?? null }));
    },
    async askVouch(slug, note) {
      const me = adult(), t = ctx.all.find((m) => m.slug === slug && m.slug !== me.slug), n = note.trim(), out = settle();
      if (me.verified === "verified") throw new Error("You're already verified.");
      if (n.length < 3 || n.length > 200) throw new Error("Add one line on how you know them.");
      if (/https?:|www\./i.test(n)) throw new Error("Leave links out of the note.");
      if (!t) throw new Error("We can't ask that person. Pick someone else.");
      if (out.some((v) => v.slug === slug)) throw new Error("You already asked them.");
      if (out.length >= 5) throw new Error("You can ask 5 people in 30 days. Use another way to verify, or wait for answers.");
      mine.push({ id: ctx.id(), state: "asked", outgoing: true, name: t.full_name, slug, school: t.school ?? null, class_year: t.class_year ?? null, note: n, owner: me.slug, due: Date.now() + demoVouch.wait * (1 + out.filter((v) => v.state === "asked").length) });
    },
    async vouches() { return ctx.me() ? structuredClone([...settle().map(({ due: _d, owner: _o, ...v }) => v), ...asked.filter((v) => v.state === "asked")]) : []; },
    async answerVouch(id, yes) { ctx.verified(); const v = asked.find((x) => x.id === id && x.state === "asked"); if (!v) throw new Error("Nothing to answer."); v.state = yes ? "yes" : "no"; },
  };
}
