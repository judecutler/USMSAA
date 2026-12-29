import type { Api, Change, Fix, QueueItem } from "../types";
import type { LiveCtx } from "./ctx";
import { normalise, queueItem } from "../corrections";
type Row = Fix & { fid?: string };
const fix = ({ kind, id, field, value, votes, need, mine, state, bot }: Row): Fix => ({ kind, id, field, value, votes, need, mine, state, bot });
export function fixesLive({ db, ok, post }: LiveCtx): Pick<Api, "fixes" | "suggest" | "changes" | "undoChange"> {
  const fixes = async () => ((ok(await db.rpc("list_fixes")) ?? []) as Row[]).map(fix);
  return {
    fixes,
    async suggest(kind, id, field, value, source) {
      const f = ok(await db.rpc("suggest_fix", { k: kind, tid: id, fld: field, val: normalise(field, value), src: source ?? null })) as Row;
      if (kind !== "scholarship" || f.state !== "open" || !f.fid) return fix(f);
      // The bot reads the program's page. Give it a few seconds. If it takes longer, it finishes on its own and shows on the next visit.
      await Promise.race([post("/api/fix-check", { id: f.fid }).catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
      const same = (await fixes()).find((x) => x.kind === kind && x.id === id && x.field === field && x.value === f.value);
      return same ?? { ...fix(f), state: "applied" }; // it was open a moment ago and is gone from the list, so it went through
    },
    changes: async () => (ok(await db.rpc("list_changes")) ?? []) as Change[],
    async undoChange(cid) { ok(await db.rpc("undo_change", { cid })); },
  };
}
fixesLive.queue = async ({ db }: LiveCtx): Promise<QueueItem[]> => (((await db.rpc("fix_queue")).data ?? []) as (Row & { label: string; now: string | null; link: string | null; sources: string[] | null })[]).map((f) => queueItem(f.fid!, f, f.label, f.now, f.link, f.sources ?? []));
fixesLive.decide = async ({ db, ok }: LiveCtx, q: QueueItem, yes: boolean): Promise<void> => { if (q.type === "fix") ok(await db.rpc("decide_fix", { fid: q.id, ok: yes })); };
