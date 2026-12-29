import type { Api, Vouch, Voucher } from "../types";
import type { LiveCtx } from "./ctx";
/** Who can vouch, who can be found and what two answers do is decided in 0005_vouch.sql. */
export function vouchLive({ db, ok, post }: LiveCtx): Pick<Api, "findVouchers" | "askVouch" | "vouches" | "answerVouch"> {
  return {
    findVouchers: async (q) => (ok(await db.rpc("find_vouchers", { q })) ?? []) as Voucher[],
    async askVouch(slug, note) { ok(await db.rpc("ask_vouch", { to_slug: slug, msg: note })); await post("/api/relay", {}).catch(() => {}); /* the scheduled job sends it if this fails */ },
    vouches: async () => (ok(await db.from("my_vouches").select("*").order("created_at")) ?? []) as Vouch[],
    async answerVouch(id, yes) { ok(await db.rpc("answer_vouch", { vid: id, yes })); },
  };
}
