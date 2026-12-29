// Names, claims and approvals are decided by supabase/migrations/0004_archive.sql. This only asks.
import type { Api, QueueItem } from "../types";
import type { LiveCtx } from "./ctx";
import { checkFile, queueLine, tidy, type ArchiveExtra, type ArchiveRow, type Waiting } from "../archive";
const PAGE = 1000;
export function archiveLive({ db, ok, uid }: LiveCtx): Pick<Api, "results" | "addResults" | "claim" | "unclaim"> & ArchiveExtra {
  return {
    async results() {
      const all: ArchiveRow[] = [];
      for (;;) { const page = (ok(await db.from("results_public").select("*").order("id").range(all.length, all.length + PAGE - 1)) ?? []) as ArchiveRow[]; all.push(...page); if (page.length < PAGE) return all; }
    },
    async addResults(rows, file) {
      let path: string | null = null; const me = await uid();
      if (file) {
        checkFile(file); path = `${me}/${crypto.randomUUID()}.${{ "application/pdf": "pdf", "image/png": "png" }[file.type] ?? "jpg"}`;
        ok(await db.storage.from("verification").upload(path, file, { contentType: file.type }));
      }
      return ok(await db.rpc("submit_results", { rows: rows.map(tidy), file_path: path })) as { added: number; review: number; problems: string[] };
    },
    async claim(rid) { return ok(await db.rpc("claim_result", { rid })) as "yours" | "review"; },
    async unclaim(rid) { ok(await db.rpc("unclaim_result", { rid })); },
    async hideName(rid, note) { ok(await db.rpc("hide_result_name", { rid, why: note ?? null })); },
  };
}
archiveLive.queue = async ({ db, ok }: LiveCtx): Promise<QueueItem[]> => Promise.all(((ok(await db.from("archive_waiting").select("*").order("created_at").limit(300)) ?? []) as Waiting[]).map(async (w) =>
  queueLine(w, w.path ? (await db.storage.from("verification").createSignedUrl(w.path, 300)).data?.signedUrl : undefined)));
archiveLive.decide = async ({ db, ok }: LiveCtx, q: QueueItem, yes: boolean): Promise<void> => {
  const [type, id] = [q.id.slice(0, q.id.indexOf(":")), q.id.slice(q.id.indexOf(":") + 1)];
  if (type === "result") ok(await db.rpc("decide_result", { rid: id, ok: yes }));
  else if (type === "claim") ok(await db.rpc("decide_claim", { cid: id, ok: yes }));
  else if (type === "name") ok(await db.rpc("decide_name", { nid: id, ok: yes }));
  else if (type === "file") { const path = ok(await db.rpc("decide_result_file", { fid: id, ok: yes })) as string; ok(await db.storage.from("verification").remove([path])); }
};
