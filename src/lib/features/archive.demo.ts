// The archive in memory, with the same rules as supabase/migrations/0004_archive.sql. Results are the published ones; the claims are by invented members.
import type { Api, QueueItem } from "../types";
import type { DemoCtx } from "./ctx";
import type { Result } from "../archive-types";
import { isAdult } from "../config";
import { checkFile, checkRow, fitsSchool, isShared, mayName, nameMatches, queueLine, sameRow, tidy, type ArchiveExtra, type ArchiveRow, type Person } from "../archive";

type Claim = Person & { id: string; adult: boolean; state: "approved" | "pending" | "rejected"; member: { full_name: string; school?: string | null; class_year?: number | null } };
type Stored = Omit<ArchiveRow, "claims" | "claim_state" | "mine"> & { who: Claim[]; by?: string; off?: boolean };
type Store = { rows: Stored[]; asks: { id: string; row: string; by: string | null }[]; files: string[]; ready: Promise<void> };
const stores = new WeakMap<DemoCtx, Store>(), day = () => new Date().toISOString().slice(0, 10);
/** claimed_by is read off the claims, so it can't drift from them. */
const keep = (r: Result, state: Stored["state"], by?: string): Stored => ({ ...r, state, by, who: [], get claimed_by() { const c = isShared(this) ? undefined : this.who.find((x) => x.state === "approved"); return c ? { slug: c.slug, name: c.name } : null; } });
function store(ctx: DemoCtx): Store {
  const old = stores.get(ctx); if (old) return old;
  const s: Store = { rows: [], asks: [], files: [], ready: Promise.resolve() }; stores.set(ctx, s);
  // Loaded only when asked for, so the real site never downloads it.
  s.ready = import("@/data/archive").then(({ archive }) => {
    s.rows.push(...archive.map((r) => keep(r, "approved")));
    // Invented members only ever hold team wins that name nobody. An invented person must never sit on a real person's result.
    const free = (m: DemoCtx["all"][number]) => s.rows.filter((r) => r.kind === "team" && r.series && r.place === 1 && !r.name && !r.who.length && fitsSchool({ ...m, stops: [] }, r));
    let n = 0;
    for (const m of ctx.all) if (n < 4) for (const r of free(m).slice(0, 2)) { n++; r.who.push({ id: "sample-" + n, slug: m.slug, name: m.full_name + " (invented)", adult: true, state: "approved", member: m }); }
    const m = ctx.all.find((x) => free(x).length), r = m && free(m)[0];
    if (m && r) { const c: Claim = { id: "sample-ask", slug: m.slug, name: m.full_name + " (invented)", adult: true, state: "pending", member: { ...m, full_name: "Sample: " + m.full_name } }; r.who.push(c); ctx.queue.push(ask(r, c)); }
  });
  return s;
}
const ask = (r: Stored, c: Claim): QueueItem => queueLine({ ...r, type: "claim", id: c.id, who: c.member.full_name, who_school: c.member.school, who_class: c.member.class_year, holder: isShared(r) ? null : r.who.find((x) => x.state === "approved")?.name });

/** What this viewer gets to see of one row. The TypeScript twin of the results_public view. */
function show(ctx: DemoCtx, r: Stored): ArchiveRow {
  const me = ctx.me(), { who, by, off, ...row } = r, live = who.filter((c) => c.state === "approved"), mine = who.find((c) => c.slug === me?.slug && c.state !== "rejected");
  const claims = live.filter((c) => { if (!c.adult) return false; if (c.slug === me?.slug) return me.verified === "verified"; const m = ctx.all.find((x) => x.slug === c.slug); return !!m && (m.visibility === "public" || me?.verified === "verified"); }).map(({ slug, name }) => ({ slug, name }));
  const out: ArchiveRow = { ...row, claims, claimed_by: isShared(r) ? null : claims[0] ?? null, mine: !!mine, claim_state: (mine?.state as "approved" | "pending") ?? null };
  if (r.state === "approved") { if (off || live.some((c) => !c.adult) || !mayName(out, day())) out.name = null; if (by && r.year > +day().slice(0, 4) - 5) out.note = null; }
  return out;
}
export function archiveDemo(ctx: DemoCtx): Pick<Api, "results" | "addResults" | "claim" | "unclaim"> & ArchiveExtra {
  const load = async () => { const s = store(ctx); await s.ready; return s; }, find = async (id: string) => { const s = await load(), r = s.rows.find((x) => x.id === id && x.state === "approved"); if (!r) throw new Error("That result is not in the archive"); return { s, r }; };
  if (ctx.persona === "moderator") void load(); // so the sample claim is in the queue from the start
  return {
    results: async () => (await load()).rows.filter((r) => r.state === "approved" || (r.state === "pending" && r.by === ctx.me()?.slug)).map((r) => show(ctx, r)),
    async addResults(list, file) {
      const me = ctx.verified(), s = await load(), out = { added: 0, review: 0, problems: [] as string[] };
      if (list.length > 500) throw new Error("Send up to 500 rows at a time");
      if (file) { checkFile(file); const id = ctx.id(); s.files.push(id); ctx.queue.unshift(queueLine({ type: "file", id, who: me.full_name, who_school: me.school, who_class: me.class_year })); out.review++; }
      const seen = s.rows.map((x) => show(ctx, x));
      for (const [i, raw] of list.entries()) {
        const r = tidy(raw), problems = checkRow(r, seen), stop = problems.find((p) => p.stop), say = (t: string) => out.problems.push(`Row ${i + 1}: ${t.charAt(0).toLowerCase() + t.slice(1)}`);
        if (stop) { say(stop.text); continue; }
        if (s.rows.some((x) => x.state === "pending" && x.by === me.slug && sameRow(x, r))) { say("You already sent this one"); continue; }
        const row = keep({ ...r, id: "r-" + ctx.id() }, me.moderator ? "approved" : "pending", me.slug); s.rows.push(row); seen.push(show(ctx, row));
        if (me.moderator) out.added++; else { out.review++; ctx.queue.unshift(queueLine({ ...row, type: "result", who: me.full_name, who_school: me.school, who_class: me.class_year, checks: problems.map((p) => p.text) })); }
      }
      return out;
    },
    async claim(id) {
      const me = ctx.verified(), { r } = await find(id), old = r.who.find((c) => c.slug === me.slug);
      if (old?.state === "rejected") throw new Error("A moderator already looked at this one. Write to them if it is wrong.");
      if (old) return old.state === "approved" ? "yours" : "review";
      const good = nameMatches(me.full_name, r.name) && fitsSchool(me, r) && (isShared(r) || !r.who.some((c) => c.state === "approved"));
      const c: Claim = { id: ctx.id(), slug: me.slug, name: me.full_name, adult: isAdult(me.adult_on), state: good ? "approved" : "pending", member: me }; r.who.push(c);
      if (!good) ctx.queue.unshift(ask(r, c)); return good ? "yours" : "review";
    },
    async unclaim(id) {
      const me = ctx.need(), { r } = await find(id), i = r.who.findIndex((c) => c.slug === me.slug && c.state !== "rejected"); if (i < 0) return;
      const [c] = r.who.splice(i, 1), q = ctx.queue.findIndex((x) => x.id === "claim:" + c.id); if (q >= 0) ctx.queue.splice(q, 1);
    },
    async hideName(id, note) {
      const me = ctx.me(), { s, r } = await find(id), own = r.who.find((c) => c.slug === me?.slug && c.state === "approved");
      if (me?.moderator || (me && own && nameMatches(me.full_name, r.name))) { r.name = null; r.off = true; r.who = r.who.filter((c) => c !== own); return; }
      if (s.asks.some((a) => a.row === id)) return;
      const a = { id: ctx.id(), row: id, by: me?.slug ?? null }; s.asks.push(a); ctx.queue.unshift(queueLine({ ...r, type: "name", id: a.id, who: me?.full_name ?? "Someone signed out", why: note }));
    },
  };
}
/** The live rows, for lib/features/fixes.demo.ts to correct in place. */
archiveDemo.rows = (ctx: DemoCtx): Stored[] => store(ctx).rows;
archiveDemo.decide = async (ctx: DemoCtx, q: QueueItem, yes: boolean): Promise<void> => {
  const m = /^(result|claim|name|file):(.+)$/.exec(q.id); if (!m || (q.type !== "result" && q.type !== "claim")) return;
  if (!ctx.me()?.moderator) throw new Error("Moderators only.");
  const s = store(ctx), [, type, id] = m; await s.ready;
  if (type === "result") { const r = s.rows.find((x) => x.id === id); if (r) r.state = yes ? "approved" : "rejected"; }
  if (type === "claim") { const r = s.rows.find((x) => x.who.some((c) => c.id === id)), c = r?.who.find((x) => x.id === id); if (r && c) { if (yes && !isShared(r)) for (const x of r.who) if (x !== c && x.state === "approved") x.state = "rejected"; c.state = yes ? "approved" : "rejected"; } }
  if (type === "name") { const a = s.asks.find((x) => x.id === id), r = s.rows.find((x) => x.id === a?.row); s.asks = s.asks.filter((x) => x !== a); if (yes && r && a) { r.name = null; r.off = true; r.who = r.who.filter((c) => c.slug !== a.by); } }
};
