import type { Api } from "../types";
import type { LiveCtx } from "./ctx";
export function contactLive(ctx: LiveCtx): Pick<Api, "contact" | "setContact"> {
  void ctx;
  return {
    contact: async () => ({ via: "email", phone: null, phone_ok: false, linkedin_ok: true }),
    setContact: async () => { throw new Error("Not built yet."); },
  };
}
