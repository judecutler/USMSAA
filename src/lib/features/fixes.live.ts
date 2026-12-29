import type { Api, QueueItem } from "../types";
import type { LiveCtx } from "./ctx";
export function fixesLive(ctx: LiveCtx): Pick<Api, "fixes" | "suggest" | "changes" | "undoChange"> {
  void ctx;
  return {
    fixes: async () => [],
    suggest: async () => { throw new Error("Not built yet."); },
    changes: async () => [],
    undoChange: async () => { throw new Error("Not built yet."); },
  };
}
fixesLive.queue = async (ctx: LiveCtx): Promise<QueueItem[]> => { void ctx; return []; };
fixesLive.decide = async (ctx: LiveCtx, q: QueueItem, yes: boolean): Promise<void> => { void [ctx, q, yes]; };
