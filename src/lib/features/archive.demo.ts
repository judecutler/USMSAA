import type { Api, QueueItem } from "../types";
import type { DemoCtx } from "./ctx";
export function archiveDemo(ctx: DemoCtx): Pick<Api, "results" | "addResults" | "claim" | "unclaim"> {
  void ctx;
  return {
    results: async () => [],
    addResults: async () => { throw new Error("Not built yet."); },
    claim: async () => { throw new Error("Not built yet."); },
    unclaim: async () => { throw new Error("Not built yet."); },
  };
}
archiveDemo.decide = async (ctx: DemoCtx, q: QueueItem, yes: boolean): Promise<void> => { void [ctx, q, yes]; };
