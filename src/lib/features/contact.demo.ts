import type { Contact } from "../types";
import type { DemoCtx } from "./ctx";
import { isAdult } from "../config";
import { noContact, phoneOf, type ContactApi, type Thread } from "../warmth";
/** Invented members use different channels here, so each one can be seen. */
const demoVia: Record<string, Contact["via"]> = { "marcus-villanueva": "sms", "robert-lindqvist": "site" };
export function contactDemo(ctx: DemoCtx): ContactApi {
  let mine: Contact = { ...noContact }, asked: string | null = null; const mutes = new Map<string, Thread["how"]>();
  const adult = () => isAdult(ctx.need().adult_on);
  return {
    contact: async () => { ctx.need(); return { ...mine }; },
    async setContact(c) {
      ctx.need();
      if ((c.via === "sms" || c.phone) && !adult()) throw new Error("Texts are for members over 18.");
      if (c.phone === null) { asked = null; mine = { ...mine, phone: null, phone_ok: false, via: mine.via === "sms" ? "email" : mine.via }; }
      else if (c.phone) { ctx.verified(); asked = phoneOf(c.phone); }
      if (c.via === "sms" && !mine.phone_ok) throw new Error("Confirm your number first.");
      mine = { ...mine, via: c.via ?? mine.via, linkedin_ok: c.linkedin_ok ?? mine.linkedin_ok };
    },
    async confirmPhone(code) { if (!asked || code.trim() !== "864209") throw new Error("That code doesn’t match. In this preview the code is 864209."); mine = { ...mine, phone: asked, phone_ok: true, via: "sms" }; asked = null; },
    async reach(slug) {
      const m = ctx.all.find((x) => x.slug === slug); if (!m || ctx.me()?.verified !== "verified") return null;
      const via = slug === ctx.me()!.slug ? mine.via : demoVia[slug] ?? "email";
      // Invented people have no LinkedIn page, so the link goes to the front page.
      return { via: via === "sms" && !adult() ? "email" : via, linkedin: adult() ? m.linkedin ?? (slug === "danielle-okafor" ? "https://www.linkedin.com/" : null) : null };
    },
    threads: async (list) => Object.fromEntries(list.map((c) => { const v = demoVia[c.slug ?? ""] ?? "email"; return [c.id, { how: mutes.get(c.id) ?? null, vias: c.messages.map((x, i) => (x.mine && v === "sms" && (c.minor || !i) ? "email" : v)) }]; })),
    async mute(id, how) { ctx.need(); mutes.set(id, how); },
    deliver: async () => {},
  };
}
