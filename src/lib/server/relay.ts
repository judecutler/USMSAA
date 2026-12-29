// Carries conversations over email and text while the site keeps the record. The top half is pure and tested; the bottom half talks
// to the database, Resend and Twilio. Neither person's address or number is ever put in anything the other one gets.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { compose, first, render, type Letter, type Person } from "@/lib/warmth";
import { isAdult, org } from "@/lib/config";
import type { ArchiveRow } from "@/lib/archive";
import type { Channel, Kind } from "@/lib/types";

// Tokens ---------------------------------------------------------------------------------------------
/** Which end of the connection a masked address belongs to: the person who asked, or the person who was asked. */
export type Side = "from" | "to";
const mac = (s: string, secret: string) => createHmac("sha256", secret).update("relay:" + s).digest("hex").slice(0, 24);
/** 57 lowercase characters, because mail systems may change case and cut anything over 64 before the @. */
export function makeToken(connection: string, side: Side, secret: string): string {
  if (!secret) throw new Error("RELAY_SECRET is not set"); const s = connection.replace(/-/g, "").toLowerCase() + (side === "from" ? "a" : "b"); return s + mac(s, secret);
}
export function readToken(token: string, secret: string): { connection: string; side: Side } | null {
  const m = /^([0-9a-f]{32})([ab])([0-9a-f]{24})$/.exec(token.toLowerCase()); if (!m || !secret || !same(m[3], mac(m[1] + m[2], secret))) return null;
  return { connection: m[1].replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5"), side: m[2] === "a" ? "from" : "to" };
}
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export const maskedAddress = (token: string, domain: string) => `reply+${token}@${domain}`;
export const tokenIn = (addresses: string[], domain: string) => { for (const a of addresses) { const m = /reply\+([0-9a-z]+)@([^\s>,]+)/i.exec(a); if (m && m[2].toLowerCase() === domain.toLowerCase()) return m[1]; } return null; };

// Outgoing -------------------------------------------------------------------------------------------
export type Mail = { from: string; to: string; subject: string; text: string; html: string; reply_to?: string; headers: Record<string, string> };
export function buildEmail(l: Letter, o: { to: string; mailFrom: string; site: string; token: string | null; domain: string; connection: string }): Mail {
  const r = render(l), address = /<([^>]+)>/.exec(o.mailFrom)?.[1] ?? o.mailFrom, name = l.from.replace(/["\\<>@\r\n,;:]/g, " ").replace(/\s+/g, " ").trim(), thread = `<${o.connection}@${o.domain || new URL(o.site).hostname}>`;
  return { ...r, from: `"${name} via ${org.short}" <${address}>`, to: o.to, ...(o.token ? { reply_to: maskedAddress(o.token, o.domain) } : {}),
    // References keeps one conversation together in the reader's mail app. One-click unsubscribe mutes this conversation only.
    headers: { References: thread, "In-Reply-To": thread, "Auto-Submitted": "auto-generated", ...(o.token ? { "List-Unsubscribe": `<${o.site}/api/relay?u=${o.token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : {}) } };
}
export function buildSms(o: { from: string; body: string; url: string }): string {
  const head = `${o.from} (${org.short}): `, tail = `\n${o.url}\nText back to reply. STOP to end texts.`, room = 420 - head.length - tail.length, b = o.body.replace(/\s+/g, " ").trim();
  return head + (b.length > room ? b.slice(0, room - 1).trimEnd() + "…" : b) + tail;
}

/** One time zone, or for an unknown one every zone the number's country code could mean. */
const zones: [string, string[]][] = [["+1671", ["Pacific/Guam"]], ["+1", ["America/New_York", "Pacific/Honolulu"]], ["+81", ["Asia/Tokyo"]], ["+82", ["Asia/Seoul"]], ["+49", ["Europe/Berlin"]], ["+39", ["Europe/Rome"]], ["+34", ["Europe/Madrid"]], ["+32", ["Europe/Brussels"]], ["+31", ["Europe/Amsterdam"]], ["+44", ["Europe/London"]], ["+90", ["Europe/Istanbul"]], ["+973", ["Asia/Bahrain"]]];
const hourIn = (zone: string, at: Date) => { try { return +new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", hourCycle: "h23" }).format(at); } catch { return null; } };
/** No texts from 21:00 to 08:00 where the person is. We save their time zone when they choose texts. Without one we go by the country
    code and wait until it's daytime everywhere it covers; with neither, only 09:00 to 20:00 UTC. */
export function quiet(at: Date, zone: string | null, phone = ""): boolean {
  const h = zone ? hourIn(zone, at) : null, out = (x: number) => x < 8 || x >= 21; if (h !== null) return out(h);
  const guess = zones.find(([c]) => phone.startsWith(c)); if (guess) return guess[1].some((z) => out(hourIn(z, at) ?? 0));
  const u = at.getUTCHours(); return u < 9 || u >= 20;
}
/** The one place that decides how a message goes out. */
export function pickChannel(o: { via: Channel; phoneOk: boolean; accepted: boolean; initial: boolean; anyMinor: boolean; mail: boolean; sms: boolean }): Channel {
  if (o.via === "site") return "site";
  if (o.via === "sms" && o.phoneOk && o.sms && o.accepted && !o.initial && !o.anyMinor) return "sms";
  return o.mail ? "email" : "site";
}

// Incoming -------------------------------------------------------------------------------------------
/** Resend signs webhooks the Svix way: HMAC-SHA256 of "id.timestamp.body". Anything missing, old or odd is refused. */
export function svixOk(h: { get(k: string): string | null }, raw: string, secret: string | undefined, now = Date.now()): boolean {
  const id = h.get("svix-id"), ts = h.get("svix-timestamp"), sig = h.get("svix-signature"); if (!secret || !id || !ts || !sig || !/^\d+$/.test(ts) || Math.abs(now / 1000 - +ts) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64"); if (!key.length) return false;
  const want = createHmac("sha256", key).update(`${id}.${ts}.${raw}`).digest("base64");
  return sig.split(" ").some((s) => s.startsWith("v1,") && same(s.slice(3), want));
}
/** Twilio signs the exact public URL followed by every form field in name order, with HMAC-SHA1. */
export function twilioOk(sig: string | null, url: string, form: Record<string, string>, token: string | undefined): boolean {
  if (!sig || !token) return false;
  return same(sig, createHmac("sha1", token).update(url + Object.keys(form).sort().map((k) => k + form[k]).join("")).digest("base64"));
}
/** Out-of-office notes and list mail must not become messages, or accept a request on someone's behalf. */
export function isAuto(headers: Record<string, string>, subject = ""): boolean {
  const h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).toLowerCase()]));
  return (!!h["auto-submitted"] && h["auto-submitted"] !== "no") || /bulk|list|junk|auto_reply/.test(h.precedence ?? "") || !!h["x-autoreply"] || !!h["x-autorespond"] || !!h["list-id"] || h["return-path"] === "<>" || /^(automatic reply|auto(matic)?[- ]?(reply|response)|out of (the )?office|undeliverable|delivery status notification)\b/i.test(subject);
}
const quoteStarts = [
  /^[>\s]*On (?=[^\n]*\d)(?:[^\n]*\n){0,3}?[^\n]*\bwrote:\s*$/m,                    // Gmail and Apple Mail, wrapped or not
  /^[^\n]{0,200}<[^<>\n]+@[^<>\n]+>[^\n]{0,40}:\s*$/m,                              // the same line in other languages
  /^[>\s]*-{2,}\s*(Original Message|Forwarded message|Ursprüngliche Nachricht)\s*-{2,}\s*$/im,
  /^[ \t]*_{10,}[ \t]*$/m,                                                         // Outlook's rule
  /^[>\s*]*(From|Von):[^\n]*\n(?:[^\n]*\n){0,3}?[ \t*]*(Sent|Date|To|Subject|Gesendet|An):/m,
  /^Begin forwarded message:/m,
  /^[^\n]*reply\+[0-9a-f]{57}@/im,                                                 // our own masked address, whatever the mail app wrote around it
];
/** What the person typed, without the mail app's copy of the earlier message or a signature. */
export function stripQuoted(raw: string): string {
  const t = raw.slice(0, 200_000).replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").replace(/[\u200b\ufeff]/g, "");
  const tidy = (s: string) => s.split("\n").filter((l) => !/^\s*>/.test(l)).join("\n").replace(/^-- ?\n[\s\S]*$/m, "").replace(/^\s*(Sent from my \w[^\n]{0,40}|Sent from Outlook[^\n]*|Get Outlook for [^\n]*|Sent from (Mail|Yahoo)[^\n]*)\s*$/gim, "").replace(/\n{3,}/g, "\n\n").trim();
  const cut = Math.min(t.length, ...quoteStarts.map((r) => r.exec(t)?.index ?? t.length)), top = tidy(t.slice(0, cut));
  if (top || cut === t.length) return top;
  // They wrote below the quote. Drop the header line and every quoted line, keep the rest.
  return /^\s*>/m.test(t.slice(cut)) ? tidy(quoteStarts.slice(0, 2).reduce((s, r) => s.replace(r, ""), t)) : "";
}
export const htmlToText = (h: string) => h.slice(0, 500_000).replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, "").replace(/<blockquote\b[\s\S]*<\/blockquote>/gi, "").replace(/<(br|\/p|\/div|\/li|\/tr)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#(\d{1,6});/g, (_, n) => (+n <= 0x10ffff ? String.fromCodePoint(+n) : "")).replace(/&amp;/gi, "&");
/** Signatures often carry the sender's own address or number. Those two never travel. */
export function hideOwn(text: string, email: string | null, phone: string | null): string {
  let t = text; if (email) t = t.replace(new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "[address hidden]");
  const d = phone?.replace(/\D/g, "") ?? ""; if (d.length < 8) return t; const local = d.startsWith("1") && d.length === 11 ? d.slice(1) : d.slice(-9);
  return t.replace(new RegExp("\\+?(?:\\d[ ().-]{0,3}){0,4}" + [...local].join("[ ().-]{0,3}") + "(?!\\d)", "g"), "[number hidden]");
}
/** A mail signature gives away a student's last name and school address. */
const noLast = (t: string, name: string) => name.trim().split(/\s+/).slice(1).reduce((s, w) => s.replace(new RegExp("(?<!\\p{L})" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?!\\p{L})", "giu"), ""), t.replace(/[^\s@<>]+@[^\s@<>]+\.\w+/g, "[address hidden]"));
const LIMIT = 3800;
export function toBody(text: string, dropped: number): string {
  const note = dropped ? `\n\n[${dropped === 1 ? "An attachment was" : dropped + " attachments were"} left out. Only text goes through.]` : "", t = text.trim();
  return ((t.length > LIMIT ? t.slice(0, LIMIT) + "…\n\n[Cut here. That was longer than we carry.]" : t) + note).trim();
}
/** Texts have no masked address, so with several people texting at once we need a name. Never guess: a wrong guess shows one person's words to another. */
export function pickThread(body: string, threads: { id: string; name: string }[]): { id: string; body: string } | null {
  if (threads.length === 1) return { id: threads[0].id, body };
  const hits = threads.filter((t) => [t.name, first(t.name)].some((n) => new RegExp("^\\s*" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*[:,-]", "i").test(body)));
  return hits.length === 1 ? { id: hits[0].id, body: body.replace(/^[^:,-]*[:,-]\s*/, "") } : null;
}

// Sending --------------------------------------------------------------------------------------------
const env = () => ({ secret: process.env.RELAY_SECRET ?? "", domain: process.env.REPLY_DOMAIN ?? "", mailKey: process.env.RESEND_API_KEY ?? "", mailFrom: process.env.MAIL_FROM ?? "", site: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  sid: process.env.TWILIO_ACCOUNT_SID ?? "", auth: process.env.TWILIO_AUTH_TOKEN ?? "", number: process.env.TWILIO_FROM ?? "" });
export const smsReady = () => { const e = env(); return !!(e.sid && e.auth && e.number); };
/** Always gives up after ten seconds, so one slow call can't hold the rest. */
async function sendMail(m: Omit<Mail, "headers"> & { headers?: Record<string, string> }, key: string): Promise<string> {
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${env().mailKey}`, "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify(m), signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error("email " + r.status); return ((await r.json()) as { id?: string }).id ?? "";
}
/** null means Twilio said no, so nothing was sent and email can take over. A thrown error means we can't tell. */
export async function sendSms(to: string, body: string): Promise<string | null> {
  const e = env(), from: Record<string, string> = e.number.startsWith("MG") ? { MessagingServiceSid: e.number } : { From: e.number };
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${e.sid}/Messages.json`, { method: "POST", headers: { authorization: "Basic " + Buffer.from(`${e.sid}:${e.auth}`).toString("base64") }, body: new URLSearchParams({ To: to, Body: body, ...from }), signal: AbortSignal.timeout(10_000) });
  if (r.status >= 500) throw new Error("text " + r.status); return r.ok ? (((await r.json()) as { sid?: string }).sid ?? "") : null;
}
const emailOf = async (db: SupabaseClient, uid: string) => (await db.auth.admin.getUserById(uid)).data.user?.email ?? null;
type Row = { id: string; connection_id: string; message_id: number | null; recipient: string; tries: number };
type Prof = Person & { id: string; adult_on: string | null };
const must = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

/** Sends whatever is due. Run after each message, and by the sweep for anything that didn't make it. Safe to run twice at once. */
export async function sendDue(db: SupabaseClient, o: { by?: string; limit?: number; now?: Date } = {}) {
  const rows = must(await db.rpc("claim_deliveries", { lim: o.limit ?? 20, thread_of: o.by ?? null })) as Row[] | null, log = { sent: 0, later: 0, failed: 0 };
  for (const d of rows ?? []) {
    const set = async (x: object) => must(await db.from("deliveries").update(x).eq("id", d.id));
    try { const r = await sendOne(db, d, o.now ?? new Date(), set); await set(r); log[r.state === "pending" ? "later" : "sent"]++; }
    catch (e) { const dead = d.tries >= 6; log.failed++; await set({ state: dead ? "failed" : "pending", error: (e as Error).message.slice(0, 200), not_before: new Date(Date.now() + 5 * 6e4 * 2 ** d.tries).toISOString() }).catch(() => {}); }
  }
  return log;
}
async function sendOne(db: SupabaseClient, d: Row, now: Date, set: (x: object) => Promise<unknown>): Promise<{ state: "sent" | "skipped" | "pending"; channel?: Channel; provider_id?: string; not_before?: string; error?: null; tries?: number }> {
  const e = env(), cols = "id,slug,full_name,role,school,class_year,stops,topics,area,adult_on";
  const c = must(await db.from("connections").select("id,from_id,to_id,kind,state").eq("id", d.connection_id).single()) as { id: string; from_id: string; to_id: string; kind: Kind; state: string };
  if ((must(await db.from("contact_mutes").select("how").eq("connection_id", c.id).or(`profile_id.eq.${d.recipient},how.eq.blocked`)) ?? []).length) return { state: "skipped" };
  const people = must(await db.from("profiles").select(cols).in("id", [c.from_id, c.to_id])) as Prof[], them = people.find((p) => p.id === d.recipient)!, me = people.find((p) => p.id !== d.recipient)!;
  const msgs = must(await db.from("messages").select("id,body").eq("connection_id", c.id).order("id").limit(1)) as { id: number }[], initial = d.message_id !== null && msgs[0]?.id === d.message_id;
  const body = d.message_id === null ? `${first(me.full_name)} said yes. You can write back now.` : (must(await db.from("messages").select("body").eq("id", d.message_id).single()) as { body: string }).body;
  const pref = (must(await db.from("contact_prefs").select("via,phone,phone_ok,time_zone").eq("profile_id", d.recipient).maybeSingle()) ?? { via: "email", phone: null, phone_ok: false, time_zone: null }) as { via: Channel; phone: string | null; phone_ok: boolean; time_zone: string | null };
  const minor = !isAdult(me.adult_on, now), anyMinor = minor || !isAdult(them.adult_on, now), url = `${e.site}/account/inbox?t=${c.id}`, to = await emailOf(db, d.recipient);
  let channel = pickChannel({ via: pref.via, phoneOk: pref.phone_ok, accepted: c.state === "accepted", initial, anyMinor, mail: !!(e.mailKey && e.mailFrom && to), sms: smsReady() });
  if (channel === "sms") {
    if (quiet(now, pref.time_zone, pref.phone!)) return { state: "pending", not_before: new Date(+now + 30 * 6e4).toISOString(), tries: d.tries - 1 };
    await set({ channel: "sms" }); // From here a crash must not send it again: see claim_deliveries.
    let sid: string | null; try { sid = await sendSms(pref.phone!, buildSms({ from: me.full_name, body, url })); } catch { sid = "unknown"; }
    if (sid !== null) return { state: "sent", channel, provider_id: sid, error: null };
    channel = e.mailKey && e.mailFrom && to ? "email" : "site";
  }
  if (channel === "site") return { state: "sent", channel, error: null };
  await set({ channel: "email" });
  const token = e.secret && e.domain ? makeToken(c.id, d.recipient === c.from_id ? "from" : "to", e.secret) : null;
  const letter = compose(me, them, { kind: c.kind, body, results: initial && !anyMinor ? await wins(db, [me, them]) : [], minor, anyMinor, initial, url, canReply: !!token, pending: c.state === "pending", asker: c.from_id === me.id ? "a" : "b" });
  return { state: "sent", channel, provider_id: await sendMail(buildEmail(letter, { to: to!, mailFrom: e.mailFrom, site: e.site, token, domain: e.domain, connection: c.id }), d.id), error: null };
}
/** Claimed results for two people. If the archive can't be read, the letter only loses its team line. */
async function wins(db: SupabaseClient, people: Prof[]): Promise<ArchiveRow[]> {
  const { data: claims } = await db.from("result_claims").select("result_id,profile_id").eq("state", "approved").in("profile_id", people.map((p) => p.id)), held = (claims ?? []) as { result_id: string; profile_id: string }[]; if (!held.length) return [];
  const { data } = await db.from("results").select("*").eq("state", "approved").in("id", [...new Set(held.map((h) => h.result_id))]);
  return ((data ?? []) as ArchiveRow[]).map((r) => ({ ...r, claims: held.filter((h) => h.result_id === r.id).map((h) => people.find((p) => p.id === h.profile_id)!).map((p) => ({ slug: p.slug, name: p.full_name })) }));
}

// Receiving ------------------------------------------------------------------------------------------
export type Inbound = { id: string; from: string; to: string[]; subject: string; text: string | null; html: string | null; headers: Record<string, string>; attachments: number; dmarc?: string | null };
const why: Record<string, string> = {
  other_address: "it came from a different address than the one on your account. Send it again from this address, or answer on the site",
  empty: "we couldn’t find any text in it", ended: "this conversation has ended", waiting: "they haven’t accepted your request yet", too_many: "you’ve sent a lot in the last hour. Try again later",
};
/** Returns what happened. Problems the member can fix are explained to the address on their account, never to whoever wrote in. */
export async function takeEmail(db: SupabaseClient, m: Inbound): Promise<string> {
  const e = env(), t = tokenIn(m.to, e.domain), k = t && readToken(t, e.secret); if (!k) return "no_token";
  if (isAuto(m.headers, m.subject)) return "auto";
  const c = must(await db.from("connections").select("id,from_id,to_id").eq("id", k.connection).maybeSingle()) as { from_id: string; to_id: string } | null; if (!c) return "no_token";
  const uid = k.side === "from" ? c.from_id : c.to_id, own = await emailOf(db, uid), sender = (/<([^<>]+)>\s*$/.exec(m.from)?.[1] ?? m.from).trim().toLowerCase(); if (!own) return "no_token";
  const pref = must(await db.from("contact_prefs").select("phone").eq("profile_id", uid).maybeSingle()) as { phone: string | null } | null, who = must(await db.from("profiles").select("full_name,adult_on").eq("id", uid).single()) as { full_name: string; adult_on: string | null };
  let r: string;
  if (sender !== own.toLowerCase() || m.dmarc === "fail") r = "other_address";
  else { const said = stripQuoted(m.text?.trim() ? m.text : htmlToText(m.html ?? "")), clean = hideOwn(said, own, pref?.phone ?? null), body = toBody(isAdult(who.adult_on) ? clean : noLast(clean, who.full_name), m.attachments); r = said || m.attachments ? await store(db, k.connection, uid, body, "email", m.id) : "empty"; }
  if (why[r] && e.mailKey) await sendMail({ from: e.mailFrom, to: own, subject: "Your reply wasn’t delivered", text: `Your reply on ${org.short} wasn’t delivered because ${why[r]}.\n\nThe conversation: ${e.site}/account/inbox?t=${k.connection}\n`, html: `<p>Your reply on ${org.short} wasn’t delivered because ${why[r]}.</p><p><a href="${e.site}/account/inbox?t=${k.connection}">Open the conversation</a></p>`, headers: { "Auto-Submitted": "auto-replied" } }, "notice-" + createHash("sha256").update(m.id).digest("hex").slice(0, 40)).catch(() => {});
  return r;
}
const store = async (db: SupabaseClient, cid: string, uid: string, txt: string, how: "email" | "sms", ext: string) => {
  const r = must(await db.rpc("relay_inbound", { cid, uid, txt, how, ext: createHash("sha256").update(how + ext).digest("hex") })) as string;
  if (r === "stored") await sendDue(db, { by: uid }).catch(() => {}); // the sweep picks up anything left
  return r;
};
/** Returns what to text back, or "" for nothing. */
export async function takeSms(db: SupabaseClient, m: { id: string; from: string; body: string; media: number; opt?: string }): Promise<string> {
  const p = must(await db.from("contact_prefs").select("profile_id,phone").eq("phone", m.from).eq("phone_ok", true).maybeSingle()) as { profile_id: string; phone: string } | null; if (!p) return "";
  const word = m.body.trim().toUpperCase();
  // Twilio answers STOP and START itself. We only remember the choice, and email takes over.
  if (m.opt === "STOP" || /^(STOP|STOPALL|UNSUBSCRIBE|CANCEL|END|QUIT|REVOKE|OPTOUT)$/.test(word)) { must(await db.from("contact_prefs").update({ via: "email", sms_stopped_at: new Date().toISOString() }).eq("profile_id", p.profile_id).eq("via", "sms")); return ""; }
  if (m.opt === "START" || /^(START|UNSTOP)$/.test(word)) { must(await db.from("contact_prefs").update({ via: "sms", sms_opt_in_at: new Date().toISOString(), sms_stopped_at: null }).eq("profile_id", p.profile_id)); return ""; }
  if (m.opt === "HELP" || /^(HELP|INFO)$/.test(word)) return "";
  const sent = must(await db.from("deliveries").select("connection_id,connections(from_id,to_id)").eq("recipient", p.profile_id).eq("channel", "sms").eq("state", "sent").gt("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(100)) as unknown as { connection_id: string; connections: { from_id: string; to_id: string } }[];
  const other = new Map(sent.map((d) => [d.connection_id, d.connections.from_id === p.profile_id ? d.connections.to_id : d.connections.from_id])), e = env();
  if (!other.size) return `Answer on the site: ${e.site}/account/inbox`;
  const names = must(await db.from("profiles").select("id,full_name").in("id", [...other.values()])) as { id: string; full_name: string }[], threads = [...other].map(([id, u]) => ({ id, name: names.find((n) => n.id === u)?.full_name ?? "" })).filter((t) => t.name);
  const hit = pickThread(m.body, threads); if (!hit) return `Who is that for? Start with a name, like "${first(threads[0].name)}: ..."\n${threads.slice(0, 5).map((t) => t.name).join(", ")}`;
  const own = await emailOf(db, p.profile_id), body = toBody(hideOwn(hit.body, own, p.phone), m.media); if (!body) return "";
  const r = await store(db, hit.id, p.profile_id, body, "sms", m.id); return why[r] ? `Not delivered: ${why[r]}.` : "";
}
