import type { Api, Change, Fix, FixKind, QueueItem } from "../types";
import type { DemoCtx } from "./ctx";
import { archiveDemo } from "./archive.demo";
import { decide, delicate, flipped, normalise, queueItem, valueOf, type Vote } from "../corrections";

type Open = { fid: string; kind: FixKind; id: string; field: string; value: string; votes: Vote[]; bot: Fix["bot"]; state: Fix["state"]; refused?: string };
type Store = { fixes: Open[]; log: (Change & { by: Change["by"] })[]; sent: { who: string; at: number }[] };
const stores = new WeakMap<DemoCtx, Store>(), DAY = 864e5, ago = (d: number) => new Date(Date.now() - d * DAY).toISOString();
/** An invented member who joined long ago and on their own. */
const member = (n: number, at = 2): Vote => ({ who: "invented-" + n, at: ago(at), verified: ago(200 + n), joined: ago(300 + n * 3) });

// Invented suggestions, so the preview shows how it works. The one change in the log ends at the real value, so no listing is altered.
function store(ctx: DemoCtx): Store {
  let s = stores.get(ctx); if (s) return s;
  s = { sent: [], fixes: [
    { fid: "fix-1", kind: "scholarship", id: "hsf", field: "deadline", value: "2027-02-16", votes: [member(1), member(2)], bot: "unsure", state: "open" },
    { fid: "fix-2", kind: "scholarship", id: "navy-league", field: "levels", value: "12,college", votes: [member(3, 1)], bot: "unsure", state: "open" },
  ], log: [{ id: "change-1", kind: "scholarship", target: "napoli-osc", label: "Napoli Operational Support Club Scholarship", field: "deadline", before: "2027-03-13", after: "2027-03-14", by: "members", votes: 3, at: ago(1), undone: false }] };
  stores.set(ctx, s); return s;
}
type Target = { label: string; get: (f: string) => string | null; set: (f: string, v: string | null) => void; link: string | null; row: { name?: string | null; claimed?: boolean; recent?: boolean } };
function target(ctx: DemoCtx, kind: FixKind, id: string): Target | null {
  const s = kind === "scholarship" ? ctx.scholarships.find((x) => x.id === id) : undefined;
  if (s) return { label: s.name, link: s.url, row: {}, get: (f) => valueOf(s, f), set: (f, v) => { Object.assign(s, { [f]: f === "levels" ? (v ? v.split(",") : []) : v, checked_at: new Date().toISOString().slice(0, 10) }); } };
  const r = kind === "result" ? archiveDemo.rows(ctx).find((x) => x.id === id && x.state === "approved") : undefined;
  return r ? { label: [r.year, r.series === "far-east" ? "Far East" : r.series === "euros" ? "Euros" : "", r.activity.replace(/-/g, " ")].filter(Boolean).join(" ") + (r.event ? ", " + r.event : ""), link: null, row: { name: r.name, claimed: !!r.claimed_by, recent: !!r.off || r.year > new Date().getFullYear() - 5 },
    get: (f) => { const v = r[f as "mark"]; return v == null ? null : String(v); }, set: (f, v) => { Object.assign(r, { [f]: v && (f === "year" || f === "place") ? +v : v }); } } : null;
}
const about = (a: { kind: string; field: string }, b: { kind: string; field: string }) => a.kind === b.kind && a.field === b.field;
const history = (s: Store, f: { kind: string; id: string; field: string }) => s.log.filter((c) => about(c, f) && c.target === f.id);
function judge(s: Store, t: Target, f: Open) {
  const refused = s.fixes.some((o) => o !== f && o.refused && about(o, f) && o.id === f.id && o.value === f.value && Date.now() - +new Date(o.refused) < 30 * DAY);
  return decide({ field: f.field, votes: f.votes, bot: f.bot, current: t.get(f.field), proposed: f.value, hold: refused || flipped(history(s, f)) || (f.kind === "result" && delicate(f.field, t.get(f.field), f.value, t.row)) });
}
function apply(ctx: DemoCtx, s: Store, t: Target, f: Open, by: Change["by"], votes: number) {
  s.log.unshift({ id: ctx.id(), kind: f.kind, target: f.id, label: t.label, field: f.field, before: t.get(f.field), after: f.value, by, votes, at: new Date().toISOString(), undone: false });
  t.set(f.field, f.value); f.state = "applied";
  for (const o of s.fixes) if (about(o, f) && o.id === f.id && o.state !== "applied") o.bot = null;
}
/** Applies, queues or closes a suggestion after anything about it changed. */
function settle(ctx: DemoCtx, s: Store, f: Open) {
  const t = target(ctx, f.kind, f.id); if (!t || (f.state !== "open" && f.state !== "review")) return;
  const d = judge(s, t, f), at = ctx.queue.findIndex((q) => q.type === "fix" && q.id === f.fid); if (at >= 0) ctx.queue.splice(at, 1);
  if (d.state === "applied") apply(ctx, s, t, f, d.votes < 3 ? "bot" : "members", d.votes);
  else { f.state = d.state; if (d.state === "review") ctx.queue.unshift(queueItem(f.fid, { ...f, votes: d.votes }, t.label, t.get(f.field), t.link)); }
}
const need = (ctx: DemoCtx) => { if (!ctx.me()?.moderator) throw new Error("Moderators only."); };

export function fixesDemo(ctx: DemoCtx): Pick<Api, "fixes" | "suggest" | "changes" | "undoChange"> {
  const view = (f: Open): Fix => { const t = target(ctx, f.kind, f.id)!, d = judge(store(ctx), t, f); return { kind: f.kind, id: f.id, field: f.field, value: f.value, votes: d.votes, need: d.need, mine: f.votes.some((v) => v.who === ctx.me()?.slug), state: f.state, bot: f.bot }; };
  const seen = (f: { kind: FixKind; id: string; field: string }) => f.field !== "name" || !!ctx.me()?.moderator || !target(ctx, f.kind, f.id)?.row.recent;
  return {
    fixes: async () => store(ctx).fixes.filter((f) => (f.state === "open" || f.state === "review") && target(ctx, f.kind, f.id) && seen(f) && (ctx.me()?.verified === "verified" || ["deadline", "levels", "overseas", "year", "place"].includes(f.field))).map(view).filter((f) => f.votes || f.mine),
    async suggest(kind, id, field, raw) {
      const me = ctx.verified(), s = store(ctx), value = normalise(field, raw), t = target(ctx, kind, id); if (!t) throw new Error("Not found");
      const live = s.fixes.filter((f) => f.kind === kind && f.id === id && f.field === field && (f.state === "open" || f.state === "review"));
      let took = false; for (const f of live) if (f.value !== value && f.votes.some((v) => v.who === me.slug)) { f.votes = f.votes.filter((v) => v.who !== me.slug); took = true; settle(ctx, s, f); }
      if (t.get(field) === value) { if (!took) throw new Error("That’s what it says now."); return { kind, id, field, value, votes: 0, need: 3, mine: false, state: "rejected", bot: null }; }
      let f = live.find((x) => x.value === value);
      if (!f?.votes.some((v) => v.who === me.slug)) { if (s.sent.filter((x) => x.who === me.slug && Date.now() - x.at < DAY).length >= 10) throw new Error("That’s ten suggestions today. Come back tomorrow."); s.sent.push({ who: me.slug, at: Date.now() }); }
      if (!f) s.fixes.push((f = { fid: "fix-" + ctx.id(), kind, id, field, value, votes: [], bot: null, state: "open" }));
      f.votes = [...f.votes.filter((v) => v.who !== me.slug), { ...member(0, 0), who: me.slug }];
      const before = view(f); settle(ctx, s, f); return f.state === "applied" ? { ...before, state: "applied" } : view(f);
    },
    changes: async () => structuredClone(store(ctx).log.filter((c) => seen({ ...c, id: c.target }))),
    async undoChange(id) {
      need(ctx); const s = store(ctx), c = s.log.find((x) => x.id === id), t = c && target(ctx, c.kind, c.target); if (!c || !t) throw new Error("Not found");
      if (c.undone) throw new Error("already undone"); if (t.get(c.field) !== c.after) throw new Error("This has changed again since. Undo the latest change first.");
      t.set(c.field, c.before); c.undone = true;
      s.log.unshift({ ...c, id: ctx.id(), before: c.after, after: c.before, by: "moderator", votes: 0, at: new Date().toISOString(), undone: false });
    },
  };
}
fixesDemo.decide = async (ctx: DemoCtx, q: QueueItem, yes: boolean): Promise<void> => {
  if (q.type !== "fix") return;
  need(ctx); const s = store(ctx), f = s.fixes.find((x) => x.fid === q.id), t = f && target(ctx, f.kind, f.id); if (!f || !t) return;
  if (yes) apply(ctx, s, t, f, "moderator", judge(s, t, f).votes); else Object.assign(f, { state: "rejected", refused: new Date().toISOString() });
};
