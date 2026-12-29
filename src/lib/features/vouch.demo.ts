import type { Api } from "../types";
import type { DemoCtx } from "./ctx";
export function vouchDemo(ctx: DemoCtx): Pick<Api, "findVouchers" | "askVouch" | "vouches" | "answerVouch"> {
  void ctx;
  return {
    findVouchers: async () => [],
    askVouch: async () => { throw new Error("Not built yet."); },
    vouches: async () => [],
    answerVouch: async () => { throw new Error("Not built yet."); },
  };
}
