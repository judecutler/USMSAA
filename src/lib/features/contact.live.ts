import type { Contact } from "../types";
import type { LiveCtx } from "./ctx";
import { noContact, phoneOf, type ContactApi, type Reach, type Thread } from "../warmth";
export function contactLive({ db, ok, uid, post }: LiveCtx): ContactApi {
  return {
    contact: async () => (ok(await db.from("contact_prefs").select("via,phone,phone_ok,linkedin_ok").eq("profile_id", await uid()).maybeSingle()) as Contact | null) ?? { ...noContact },
    async setContact(c) {
      // The time zone is what keeps texts out of the night.
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
      if (c.via || c.linkedin_ok !== undefined || c.phone !== undefined) ok(await db.rpc("set_contact", { v: c.via ?? null, li: c.linkedin_ok ?? null, tz, forget_phone: c.phone === null }));
      if (c.phone) await post("/api/relay", { phone: phoneOf(c.phone) });
    },
    confirmPhone: (code) => post("/api/relay", { code }),
    reach: async (slug) => ((ok(await db.rpc("reach_of", { to_slug: slug })) as Reach[] | null)?.[0]) ?? null,
    threads: async () => Object.fromEntries(((ok(await db.rpc("my_threads")) ?? []) as ({ id: string } & Thread)[]).map((t) => [t.id, { how: t.how, vias: t.vias ?? [] }])),
    async mute(id, how) { ok(await db.rpc("set_mute", { cid: id, h: how })); },
    deliver: () => post("/api/relay", {}).catch(() => {}),
  };
}
