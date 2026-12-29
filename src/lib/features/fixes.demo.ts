import type { Api, QueueItem } from "../types";
import type { DemoCtx } from "./ctx";
export function fixesDemo(ctx: DemoCtx): Pick<Api, "fixes" | "suggest" | "changes" | "undoChange"> {
  void ctx;
  return {
    fixes: async () => [],
    suggest: async () => { throw new Error("Not built yet."); },
    changes: async () => [],
    undoChange: async () => { throw new Error("Not built yet."); },
  };
}
fixesDemo.decide = async (ctx: DemoCtx, q: QueueItem, yes: boolean): Promise<void> => { void [ctx, q, yes]; };
