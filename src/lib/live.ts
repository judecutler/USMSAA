// The real service. All privacy decisions are made by the database (supabase/migrations), never here.
import { createBrowserClient } from "@supabase/ssr";
import type { Api, Connection, Me, Member, Post, QueueItem } from "./types";
import { adultOn } from "./config";
import type { LiveCtx } from "./features/ctx";
import { vouchLive } from "./features/vouch.live";
import { contactLive } from "./features/contact.live";
import { archiveLive } from "./features/archive.live";
import { fixesLive } from "./features/fixes.live";
import { hoursLive } from "./features/hours.live";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export function liveApi(): Api {
  const db = createBrowserClient(supabaseUrl, supabaseKey);
  const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };
  const uid = async () => { const { data } = await db.auth.getUser(); if (!data.user) throw new Error("Sign in first."); return data.user.id; };
  const back = (to: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(to)}`;
  const post = async (path: string, body: object) => {
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "Something went wrong. Try again.");
  };
  const ctx: LiveCtx = { db, ok, uid, post };
  const parts = [vouchLive(ctx), contactLive(ctx), archiveLive(ctx), fixesLive(ctx), hoursLive(ctx)] as const;
  return {
    ...parts[0], ...parts[1], ...parts[2], ...parts[3], ...parts[4],
    demo: false,
    async me() {
      const { data } = await db.auth.getUser(); if (!data.user) return null;
      const [p, m] = await Promise.all([db.from("profiles").select("*").eq("id", data.user.id).maybeSingle(), db.from("moderators").select("id").eq("id", data.user.id).maybeSingle()]);
      return p.data ? ({ ...p.data, moderator: !!m.data } as Me) : null;
    },
    async start(email) { ok(await db.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: back("/account") } })); },
    async finish(email, token) {
      ok(await db.auth.verifyOtp({ email, token: token.trim(), type: "email" }));
      const p = ok(await db.from("profiles").select("adult_on").eq("id", await uid()).maybeSingle());
      return p?.adult_on ? "back" : "new";
    },
    async oauth(provider) { const { error } = await db.auth.signInWithOAuth({ provider, options: { redirectTo: back("/account") } }); if (error) throw error; },
    async basics(b) {
      ok(await db.from("profiles").update({ full_name: b.full_name, role: b.role, adult_on: adultOn(b.birth), school: b.school ?? null, class_year: b.class_year ?? null }).eq("id", await uid()));
      if (b.override) await db.rpc("redeem_override", { c: b.override }); // a bad code never blocks joining
    },
    async signOut() { await db.auth.signOut(); },
    async deleteAccount(sure) { await post("/api/account", { sure }); await db.auth.signOut({ scope: "local" }); },
    async save(p) {
      const { verified: _v, moderator: _m, slug: _s, ...rest } = p; // a new name on a verified account waits for a moderator (0009)
      delete rest.asked_name;
      ok(await db.from("profiles").update(rest).eq("id", await uid()));
    },
    members: async () => ok(await db.from("directory").select("*").order("full_name").limit(1000)) as Member[],
    member: async (slug) => ok(await db.from("directory").select("*").eq("slug", slug).maybeSingle()) as Member | null,
    areas: async () => Object.fromEntries((ok(await db.from("area_counts").select("*")) ?? []).map((r: { area: string; members: number }) => [r.area, r.members])),
    async request(slug, kind, message) { ok(await db.rpc("request_connection", { to_slug: slug, k: kind, msg: message })); },
    async connections() {
      const me = await uid(), list = ok(await db.from("my_connections").select("*").order("created_at", { ascending: false })) ?? [];
      const msgs = list.length ? ok(await db.from("messages").select("connection_id,sender,body,created_at").in("connection_id", list.map((c) => c.id)).order("id")) ?? [] : [];
      return list.map((c) => ({ ...c, messages: msgs.filter((x) => x.connection_id === c.id).map((x) => ({ mine: x.sender === me, body: x.body, at: new Date(x.created_at).toLocaleDateString() })) })) as Connection[];
    },
    async answer(cid, yes) { ok(await db.rpc("answer_connection", { cid, ok: yes })); },
    async send(connection_id, body) { ok(await db.from("messages").insert({ connection_id, sender: await uid(), body })); },
    emailCode: (email) => post("/api/verify", { email }),
    confirmCode: (code) => post("/api/verify", { code }),
    async redeem(c) { if (!ok(await db.rpc("redeem_override", { c }))) throw new Error("That code is wrong, used or expired. Ask the moderator for a new one."); },
    async makeOverride(why, birth) { return ok(await db.rpc("make_override", { why, birth })) as string; },
    async verify(method, note, file) {
      let file_path: string | null = null;
      if (file) {
        file_path = `${await uid()}/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase().replace(/\W/g, "") || "bin"}`;
        ok(await db.storage.from("verification").upload(file_path, file, { contentType: file.type }));
      }
      ok(await db.from("verifications").insert({ method, note, file_path }));
    },
    scholarships: async () => ok(await db.from("scholarships").select("*").order("deadline", { nullsFirst: false })) ?? [],
    reports: async () => ok(await db.from("scholarship_reports").select("id,name,url,problem,detail,found_by,state,created_at").order("created_at", { ascending: false }).limit(200)) ?? [],
    async report(r) { await uid(); ok(await db.from("scholarship_reports").insert(r)); },
    posts: async () => (ok(await db.from("posts").select("id,kind,base,title,body,year,source_url,state,created_at").eq("state", "approved").order("created_at", { ascending: false }).limit(500)) ?? []) as Post[],
    async addPost(p) { ok(await db.from("posts").insert(p)); },
    news: async () => ok(await db.from("news").select("*").order("published", { ascending: false }).limit(40)) ?? [],
    async flag(slug, reason) { await uid(); ok(await db.from("flags").insert({ slug, reason })); },
    async queue() {
      const [v, p, r, f, n, extra] = await Promise.all([
        db.from("verifications").select("id,method,note,file_path,profiles(full_name,school,class_year)").eq("state", "pending"),
        db.from("posts").select("id,kind,base,title,body,year,source_url,state,created_at").eq("state", "pending"), db.from("scholarship_reports").select("id,name,url,problem,detail,found_by,state,created_at").eq("state", "new"), db.from("flags").select("*").eq("done", false), db.from("profiles").select("id,full_name,asked_name,school,class_year").not("asked_name", "is", null), archiveLive.queue(ctx).then(async (a) => [...a, ...(await fixesLive.queue(ctx))])]);
      const vs = await Promise.all((v.data ?? []).map(async (x): Promise<QueueItem> => {
        const who = x.profiles as unknown as { full_name: string; school: string | null; class_year: number | null };
        const link = x.file_path ? (await db.storage.from("verification").createSignedUrl(x.file_path, 300)).data?.signedUrl : undefined;
        return { id: x.id, type: "verification", title: [who.full_name, who.school, who.class_year].filter(Boolean).join(", "), detail: `Method: ${x.method.replace("_", " ")}. ${x.note ?? ""}`, link };
      }));
      return [...vs, ...(p.data ?? []).map((x) => ({ id: x.id, type: "post" as const, title: `${x.kind}: ${x.title}`, detail: x.body, link: x.source_url ?? undefined })),
        ...(r.data ?? []).map((x) => ({ id: x.id, type: "report" as const, title: x.name, detail: `${x.problem}. ${x.detail ?? ""}`, link: x.url })),
        ...(f.data ?? []).map((x) => ({ id: x.id, type: "flag" as const, title: "Profile reported: " + x.slug, detail: x.reason })),
        ...(n.data ?? []).map((x) => ({ id: x.id, type: "name" as const, title: `${x.full_name} to ${x.asked_name}`, detail: [x.school, x.class_year].filter(Boolean).join(", ") })), ...extra];
    },
    async decide(q, yes) {
      if (q.type === "verification") {
        const path = ok(await db.rpc("decide_verification", { vid: q.id, ok: yes })) as string | null;
        if (path) ok(await db.storage.from("verification").remove([path]));
      } else if (q.type === "post") ok(await db.from("posts").update({ state: yes ? "approved" : "rejected" }).eq("id", q.id));
      else if (q.type === "report") ok(await db.from("scholarship_reports").update({ state: yes ? "confirmed" : "dismissed" }).eq("id", q.id));
      else if (q.type === "flag") ok(await db.from("flags").update({ done: true }).eq("id", q.id));
      else if (q.type === "name") { const p = ok(await db.from("profiles").select("asked_name").eq("id", q.id).single()) as { asked_name: string | null }; if (p.asked_name) ok(await db.from("profiles").update({ asked_name: null, ...(yes ? { full_name: p.asked_name } : {}) }).eq("id", q.id)); }
      else if (q.type === "fix") await fixesLive.decide(ctx, q, yes);
      else await archiveLive.decide(ctx, q, yes);
    },
  };
}
