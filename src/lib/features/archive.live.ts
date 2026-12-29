import type { Api, QueueItem } from "../types";
import type { LiveCtx } from "./ctx";
export function archiveLive(ctx: LiveCtx): Pick<Api, "results" | "addResults" | "claim" | "unclaim"> {
  void ctx;
  return {
    results: async () => [],
    addResults: async () => { throw new Error("Not built yet."); },
    claim: async () => { throw new Error("Not built yet."); },
    unclaim: async () => { throw new Error("Not built yet."); },
  };
}
archiveLive.queue = async (ctx: LiveCtx): Promise<QueueItem[]> => { void ctx; return []; };
archiveLive.decide = async (ctx: LiveCtx, q: QueueItem, yes: boolean): Promise<void> => { void [ctx, q, yes]; };
