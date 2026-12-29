// Warmth, the masked relay, and the database rules behind them. The flow tests run the real server code against the real migrations,
// with only Resend, Twilio and the sign-in service replaced.
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { compose, intro, phoneOf, render, ties, warmth, whereTo, type Person } from "../src/lib/warmth";
import { buildEmail, buildSms, hideOwn, htmlToText, isAuto, makeToken, maskedAddress, pickChannel, pickThread, quiet, readToken, sendDue, stripQuoted, svixOk, takeEmail, takeSms, toBody, tokenIn, twilioOk, type Inbound } from "../src/lib/server/relay";
import { demoApi } from "../src/lib/demo";
import { contactOf } from "../src/lib/warmth";

const who = (full_name: string, x: Partial<Person> = {}): Person => ({ slug: full_name.toLowerCase().replace(/\W+/g, "-"), full_name, role: "alum", school: null, class_year: null, stops: [], topics: [], area: null, ...x });
const king = "E.J. King Middle High";
const jo = who("Jo Lane", { school: king, class_year: 2016, stops: [{ base: "sasebo", from: 2010, to: 2016 }], area: "GA" }), di = who("Di Park", { school: king, class_year: 2018, stops: [{ base: "sasebo", from: 2013, to: 2018 }], topics: ["Engineering"], area: "GA" });

test("ties: true things only, strongest first", () => {
  const t = ties(jo, di, { after: ["Engineering", "Law"] }); assert.deepEqual(t.map((x) => x.kind), ["overlap", "school", "topic", "area"]);
  assert.equal(t[0].text, "You were both in Sasebo from 2013 to 2016"); assert.match(t[1].text, /E\.J\. King MHS, classes of 2016 and 2018/);
  assert.deepEqual(ties(jo, who("No One")), []);
  const later = who("Lee", { stops: [{ base: "sasebo", from: 2019 }] }); assert.deepEqual(ties(jo, later).map((x) => x.text), ["You’ve both lived in Sasebo (E.J. King MHS), in different years"]);
  assert.equal(ties(who("A", { stops: [{ base: "sasebo", from: 2020 }] }), who("B", { stops: [{ base: "sasebo", from: 2024, to: 2025 }] }), { year: 2026 })[0].text, "You were both in Sasebo (E.J. King MHS) from 2024 to 2025");
  assert.equal(ties(jo, who("C", { stops: [{ base: "sasebo" }] }))[0].text, "You’ve both lived in Sasebo (E.J. King MHS)", "no years given, so none are claimed");
  assert.equal(ties(jo, who("D", { stops: [{ base: "seoul", from: 2001, to: 2002 }] }))[0].kind, "region"); assert.ok(warmth(t) > warmth(ties(jo, later)));
  assert.deepEqual(ties(jo, { ...di, stops: null, area: null }).map((x) => x.kind), ["school"], "hidden bases give nothing away");
});
test("ties: a shared competition comes from claimed, approved results", () => {
  const r = (slug: string, state = "approved") => ({ id: slug, series: "far-east" as const, activity: "wrestling", year: 2015, kind: "individual" as const, school: "ej-king-middle-high", src: "x", state: state as "approved", claimed_by: { slug, name: slug } });
  assert.equal(ties(jo, di, { results: [r(jo.slug), r(di.slug)] }).find((t) => t.kind === "team")?.text, "You were both at 2015 Far East wrestling for E.J. King MHS"); assert.ok(!ties(jo, di, { results: [r(jo.slug), r(di.slug, "pending")] }).some((t) => t.kind === "team"));
});
test("the opening is warm for two E.J. King kids and plain for strangers", () => {
  const a = intro(jo, di, ties(jo, di), "mentor", { after: "Engineering" }); assert.equal(a.subject, "From one E.J. King kid to another: a question");
  assert.match(a.opening, /^Hi Di,\n\nFrom one E\.J\. King kid to another: we were both in Sasebo from 2013 to 2016\. .*about engineering\?$/);
  const b = intro(jo, who("Sam Roe"), [], "connect"); assert.equal(b.subject, "Hello from Jo Lane, E.J. King MHS"); assert.match(b.opening, /I’m Jo Lane, E\.J\. King MHS class of 2016\./);
});
test("a student under 18 gives a first name and nothing else, and no ties go out", () => {
  const kid = who("Maya Thompson", { role: "student", school: king, class_year: 2028, stops: di.stops }), i = intro(kid, di, ties(kid, di), "mentor", { minor: true }), l = render(compose(kid, di, { kind: "mentor", body: i.opening, minor: true, anyMinor: true, initial: true, url: "https://x.org/t" }));
  for (const s of [l.text, l.html, l.subject]) assert.doesNotMatch(s, /Thompson|King|Sasebo|2028|What you share/); assert.match(l.text, /Moderators can read it/); assert.match(l.text, /^Maya\nStudent under 18/);
  const back = render(compose(di, kid, { kind: "mentor", body: "Sure", minor: false, anyMinor: true, initial: false, url: "u", asker: "b" })); assert.equal(back.subject, "Re: " + l.subject);
  assert.equal(pickChannel({ via: "sms", phoneOk: true, accepted: true, initial: false, anyMinor: true, mail: true, sms: true }), "email");
});
test("markup in a message or a name stays text", () => { const h = render(compose(who("<b>Al</b>"), di, { kind: "connect", body: '<img src=x onerror="a()">', initial: true, url: 'https://x"y' })).html; assert.doesNotMatch(h, /<img|<b>Al|x"y/); });

const CID = "0f0e0d0c-1111-4222-8333-444455556666", S = "relay-secret";
test("tokens: round trip, survive case changes, fit in an address, fail when touched", () => {
  const t = makeToken(CID, "to", S); assert.deepEqual(readToken(t, S), { connection: CID, side: "to" }); assert.deepEqual(readToken(t.toUpperCase(), S), { connection: CID, side: "to" }); assert.ok(("reply+" + t).length <= 64);
  assert.equal(readToken(t, "other"), null); assert.equal(readToken(t, ""), null); assert.equal(readToken(t.slice(0, 32) + "a" + t.slice(33), S), null, "the other side"); assert.equal(readToken("1" + t.slice(1), S), null); assert.equal(readToken(t.slice(0, -1), S), null);
  assert.throws(() => makeToken(CID, "to", "")); assert.equal(tokenIn([`"Jo" <${maskedAddress(t, "in.x.org")}>`], "IN.x.org"), t); assert.equal(tokenIn([maskedAddress(t, "evil.org")], "in.x.org"), null);
});
test("the email hides the real address everywhere and can be muted in one click", () => {
  const m = buildEmail(compose(jo, di, { kind: "connect", body: "Hello", initial: true, url: "https://x.org/t" }), { to: "di@example.com", mailFrom: "USMSAA <hi@x.org>", site: "https://x.org", token: makeToken(CID, "to", S), domain: "in.x.org", connection: CID });
  assert.equal(m.from, '"Jo Lane via USMSAA" <hi@x.org>'); assert.match(m.reply_to!, /^reply\+[0-9a-f]{57}@in\.x\.org$/); assert.match(m.headers["List-Unsubscribe"], /^<https:\/\/x\.org\/api\/relay\?u=/); assert.match(m.text, /You were both in Sasebo from 2013 to 2016/); assert.match(m.html, /https:\/\/x\.org\/t|x\.org/);
  assert.doesNotMatch(buildEmail({ ...compose(who('Eve" <e@evil.org>\r\nBcc: z'), di, { kind: "connect", body: "x", initial: true, url: "u" }) }, { to: "d", mailFrom: "hi@x.org", site: "https://x.org", token: null, domain: "", connection: CID }).from, /[\r\n]|evil\.org>/);
});
test("a text is short, linked, and says how to stop", () => { const s = buildSms({ from: "Jo Lane", body: "word ".repeat(300), url: "https://x.org/t" }); assert.ok(s.length <= 420); assert.match(s, /^Jo Lane \(USMSAA\): /); assert.match(s, /…\nhttps:\/\/x\.org\/t\n.*STOP/); });

test("quoted mail is removed: Gmail, Outlook, Apple Mail", () => {
  const re = maskedAddress(makeToken(CID, "to", S), "in.x.org");
  assert.equal(stripQuoted(`Yes, happy to.\r\n\r\nCall it Tuesday?\r\n\r\nOn Tue, Dec 29, 2026 at 9:14 AM Jo Lane via USMSAA <\r\n${re}> wrote:\r\n\r\n> Hi Di,\r\n>\r\n> we were both in Sasebo\r\n`), "Yes, happy to.\n\nCall it Tuesday?");
  assert.equal(stripQuoted(`Sounds good.\r\n\r\nGet Outlook for iOS<https://aka.ms/o0ukef>\r\n________________________________\r\nFrom: Jo Lane via USMSAA <hi@x.org>\r\nSent: Tuesday, December 29, 2026 9:14 AM\r\nTo: Di Park <di@example.com>\r\nSubject: Hello\r\n\r\nHi Di,`), "Sounds good.");
  assert.equal(stripQuoted(`Thanks!\n\nFrom: Jo Lane via USMSAA <hi@x.org>\nDate: Tuesday, December 29, 2026 at 9:14 AM\nTo: di@example.com\nSubject: Hello\n\nHi Di`), "Thanks!");
  assert.equal(stripQuoted(`I'd love that.\n\nSent from my iPhone\n\n> On Dec 29, 2026, at 9:14 AM, Jo Lane via USMSAA <hi@x.org> wrote:\n> \n> \u{feff}Hi Di,\n`), "I'd love that.");
  assert.equal(stripQuoted(`Gern!\n\nAm Di., 29. Dez. 2026 um 09:14 Uhr schrieb Jo Lane <${re}>:\n> Hi`), "Gern!");
  assert.equal(stripQuoted(`On Tue, Dec 29, 2026 at 9:14 AM Jo <${re}> wrote:\n> Hi Di\n\nBelow the quote.`), "Below the quote.");
  assert.equal(stripQuoted("On Monday I wrote:\nthree pages.\n\n-- \nDi Park\n555 0100"), "On Monday I wrote:\nthree pages.");
  assert.equal(stripQuoted(htmlToText("<div>Yes &amp; thanks</div><blockquote>Hi</blockquote>")), "Yes & thanks");
});
test("own address and number never travel; long mail is cut; dropped files are mentioned", () => {
  assert.equal(hideOwn("Di\nDI@example.com\n+1 (555) 010-4477 or 555.010.4477", "di@example.com", "+15550104477"), "Di\n[address hidden]\n[number hidden] or [number hidden]"); assert.equal(hideOwn("In 2013 we moved", "a@b.c", "+15550104477"), "In 2013 we moved");
  assert.ok(toBody("x".repeat(9000), 2).length <= 4000); assert.match(toBody("Here", 1), /An attachment was left out/);
});
test("out-of-office notes are not answers", () => { assert.ok(isAuto({ "Auto-Submitted": "auto-replied" })); assert.ok(isAuto({}, "Automatic reply: Hello")); assert.ok(!isAuto({ "auto-submitted": "no" }, "Re: Hello")); });
test("webhook signatures fail closed", () => {
  const key = Buffer.from("k".repeat(24)), sec = "whsec_" + key.toString("base64"), now = 1.8e12, ts = String(now / 1000), sig = "v1," + createHmac("sha256", key).update(`m1.${ts}.{}`).digest("base64"), h = (x: object = {}) => new Headers({ "svix-id": "m1", "svix-timestamp": ts, "svix-signature": "v1,bad " + sig, ...x });
  assert.ok(svixOk(h(), "{}", sec, now)); assert.ok(!svixOk(h(), "{ }", sec, now)); assert.ok(!svixOk(h(), "{}", undefined, now)); assert.ok(!svixOk(h(), "{}", "whsec_", now)); assert.ok(!svixOk(h(), "{}", sec, now + 6e5)); assert.ok(!svixOk(new Headers(), "{}", sec, now)); assert.ok(!svixOk(h({ "svix-id": "m2" }), "{}", sec, now));
  const url = "https://x.org/api/inbound/sms", f = { From: "+15550104477", Body: "Hi" }, tw = createHmac("sha1", "tok").update(url + "BodyHiFrom+15550104477").digest("base64");
  assert.ok(twilioOk(tw, url, f, "tok")); assert.ok(!twilioOk(tw, url, { ...f, Body: "Ho" }, "tok")); assert.ok(!twilioOk(tw, url, f, undefined)); assert.ok(!twilioOk(null, url, f, "tok"));
});
test("texts wait for the morning", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 0, 5, h)); assert.ok(quiet(at(13), "Asia/Tokyo")); assert.ok(!quiet(at(1), "Asia/Tokyo")); assert.ok(quiet(at(12), "Asia/Tokyo"), "21:00 exactly"); assert.ok(!quiet(at(23), "Asia/Tokyo"), "08:00 exactly");
  assert.ok(quiet(at(14), null, "+15550104477"), "4 am in Hawaii"); assert.ok(!quiet(at(20), null, "+15550104477")); assert.ok(quiet(at(8), null)); assert.ok(!quiet(at(9), "Not/AZone")); assert.ok(quiet(at(20), null));
});
test("a text with several threads needs a name", () => { const t = [{ id: "1", name: "Jo Lane" }, { id: "2", name: "Di Park" }]; assert.deepEqual(pickThread("di: yes", t), { id: "2", body: "yes" }); assert.equal(pickThread("yes", t), null); assert.equal(pickThread("Jo: x", [...t, { id: "3", name: "Jo Kim" }]), null); assert.deepEqual(pickThread("yes", t.slice(0, 1)), { id: "1", body: "yes" }); });
test("numbers and where-to lines", () => { assert.equal(phoneOf("(555) 010-4477"), "+15550104477"); assert.equal(phoneOf("+81 90-1234-5678"), "+819012345678"); assert.throws(() => phoneOf("0901234567 8")); assert.equal(whereTo("Di Park", "sms", true), "Reaches Di by email. They can just reply."); assert.match(whereTo("Di Park", "sms", false), /by text/); });

test("preview: channels, phone code and what a minor is offered match the live rules", async () => {
  const a = contactOf(demoApi("alum")); await assert.rejects(a.setContact({ via: "sms" }), /Confirm/); await a.setContact({ phone: "555 010 4477" }); await assert.rejects(a.confirmPhone("1")); await a.confirmPhone("864209"); assert.deepEqual(await a.contact(), { via: "sms", phone: "+15550104477", phone_ok: true, linkedin_ok: true });
  await a.setContact({ phone: null }); assert.equal((await a.contact()).via, "email"); assert.equal((await a.reach("marcus-villanueva"))?.via, "sms");
  const k = contactOf(demoApi("student")); await assert.rejects(k.setContact({ phone: "555 010 4477" }), /over 18/); assert.deepEqual(await k.reach("marcus-villanueva"), { via: "email", linkedin: null }); assert.deepEqual(await k.reach("danielle-okafor"), { via: "email", linkedin: null });
  assert.equal(await contactOf(demoApi("visitor")).reach("danielle-okafor"), null);
});

// Database and full flow -------------------------------------------------------------------------------
const db = new PGlite({ parsers: { 1082: (v: string) => v } }), sql = (p: string) => readFileSync(new URL("../supabase/migrations/" + p, import.meta.url), "utf8");
const [ANA, BEN, KID, CAT] = [1, 2, 3, 4].map((n) => `00000000-0000-4000-8000-00000000000${n}`), mailOf: Record<string, string> = { [ANA]: "ana@example.com", [BEN]: "ben@example.com", [KID]: "kid@example.com", [CAT]: "cat@example.com" };
async function as<T = Record<string, unknown>>(uid: string, q: string, p: unknown[] = []): Promise<T[]> { return db.transaction(async (t) => { await t.query("select set_config('request.uid', $1, true)", [uid]); await t.exec("set local role authenticated"); return (await t.query<T>(q, p)).rows; }); }
const slug = async (u: string) => (await db.query<{ slug: string }>("select slug from profiles where id=$1", [u])).rows[0].slug;
const ask = async (f: string, t: string, kind = "connect", msg = "Hello") => (await as<{ id: string }>(f, "select request_connection($1,$2,$3) id", [await slug(t), kind, msg]))[0].id;
const one = async <T = Record<string, unknown>>(q: string, p: unknown[] = []) => (await db.query<T>(q, p)).rows[0];

/** Just enough of the Supabase client to run the relay on the test database. */
class Q implements PromiseLike<{ data: unknown; error: { message: string } | null }> {
  w: string[] = []; p: unknown[] = []; tail = ""; cols = "*"; set: Record<string, unknown> | null = null; how = "all"; embed = false;
  constructor(readonly t: string) {}
  v(x: unknown) { this.p.push(x); return "$" + this.p.length; }
  select(c = "*") { this.embed = /connections\(/.test(c); this.cols = c.replace(/,connections\(.*\)/, ""); return this; }
  update(x: Record<string, unknown>) { this.set = x; return this; }
  eq(k: string, x: unknown) { this.w.push(`${k} = ${this.v(x)}`); return this; } gt(k: string, x: unknown) { this.w.push(`${k} > ${this.v(x)}`); return this; }
  in(k: string, x: unknown[]) { this.w.push(`${k} in (${x.map((y) => this.v(y)).join()})`); return this; }
  or(s: string) { this.w.push("(" + s.split(",").map((c) => { const [k, , ...r] = c.split("."); return `${k} = ${this.v(r.join("."))}`; }).join(" or ") + ")"); return this; }
  order(k: string, o?: { ascending: boolean }) { this.tail += ` order by ${k}${o?.ascending === false ? " desc" : ""}`; return this; } limit(n: number) { this.tail += " limit " + n; return this; }
  single() { this.how = "one"; return this; } maybeSingle() { this.how = "maybe"; return this; }
  async run() {
    try {
      if (this.set) { const s = Object.entries(this.set).map(([k, x]) => `${k} = ${this.v(x)}`).join(); await db.query(`update ${this.t} set ${s} where ${this.w.join(" and ")}`, this.p); return { data: null, error: null }; }
      const r = (await db.query<Record<string, unknown>>(`select ${this.cols} from ${this.t}${this.w.length ? " where " + this.w.join(" and ") : ""}${this.tail}`, this.p)).rows;
      if (this.embed) for (const x of r) x.connections = await one("select from_id, to_id from connections where id=$1", [x.connection_id]);
      return this.how === "all" ? { data: r, error: null } : r.length === 1 ? { data: r[0], error: null } : { data: null, error: this.how === "one" ? { message: "no row" } : null };
    } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
  }
  then<A, B>(a?: ((v: { data: unknown; error: { message: string } | null }) => A | PromiseLike<A>) | null, b?: ((e: unknown) => B | PromiseLike<B>) | null) { return this.run().then(a, b); }
}
const srv = { from: (t: string) => new Q(t), rpc: async (f: string, a: Record<string, unknown>) => { try { const k = Object.keys(a), r = (await db.query<Record<string, unknown>>(`select * from ${f}(${k.map((x, i) => `${x} => $${i + 1}`).join()})`, Object.values(a))).rows; return { data: f === "claim_deliveries" ? r : r[0]?.[f], error: null }; } catch (e) { return { data: null, error: { message: (e as Error).message } }; } },
  auth: { admin: { getUserById: async (u: string) => ({ data: { user: { email: mailOf[u] } } }) } } } as unknown as SupabaseClient;
type Out = { url: string; body: Record<string, string> & { headers?: Record<string, string> }; key: string | null }; let out: Out[] = [], refuse = "";
before(async () => {
  Object.assign(process.env, { RELAY_SECRET: S, REPLY_DOMAIN: "in.x.org", RESEND_API_KEY: "k", MAIL_FROM: "USMSAA <hi@x.org>", NEXT_PUBLIC_SITE_URL: "https://x.org", TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "tok", TWILIO_FROM: "+15550100000" });
  globalThis.fetch = (async (u: string, i: RequestInit) => { if (refuse && u.includes(refuse)) return new Response("{}", { status: 400 }); out.push({ url: u, body: typeof i.body === "string" ? JSON.parse(i.body) : Object.fromEntries(i.body as URLSearchParams), key: new Headers(i.headers).get("idempotency-key") }); return new Response('{"id":"p1","sid":"s1"}', { status: 200 }); }) as typeof fetch;
  await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to anon, authenticated; create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;`);
  for (const f of ["0001_init.sql", "0003_overrides_levels.sql", "0004_archive.sql", "0006_contact.sql"]) await db.exec(sql(f));
});
beforeEach(async () => {
  out = []; refuse = ""; await db.exec("delete from auth.users");
  for (const [u, m] of [[ANA, { full_name: "Ana Alum", adult_on: "1998-01-01", school: king, class_year: "2016" }], [BEN, { full_name: "Ben Brat", adult_on: "2001-01-01", school: king, class_year: "2018" }], [KID, { full_name: "Kid Surname", role: "student", adult_on: "2029-01-01", school: king }], [CAT, { full_name: "Cat Cole", adult_on: "1990-01-01" }]] as const) await db.query("insert into auth.users values ($1,$2)", [u, JSON.stringify(m)]);
  await db.query("update profiles set verified='verified', open_to='{mentoring}'");
});
const mailTo = (u: string) => out.filter((o) => o.body.to === mailOf[u]), texts = () => out.filter((o) => o.url.includes("twilio"));
const mail = (x: Partial<Inbound> & { to: string[] }): Inbound => ({ id: "in-" + Math.random(), from: `Ben <${mailOf[BEN]}>`, subject: "Re: hi", text: "Yes please", html: null, headers: {}, attachments: 0, dmarc: "pass", ...x });
const textOn = async (u: string, phone: string) => { await db.query("insert into contact_prefs (profile_id, phone, phone_ok, via, time_zone) values ($1,$2,true,'sms','UTC')", [u, phone]); }, noon = new Date(Date.UTC(2026, 11, 29, 12)), night = new Date(Date.UTC(2026, 11, 29, 23));

test("db: an address or number is out of everyone else's reach", async () => {
  await textOn(BEN, "+15550104477"); assert.equal((await as(ANA, "select * from contact_prefs")).length, 0); assert.equal((await as(BEN, "select * from contact_prefs")).length, 1);
  assert.deepEqual(await as(ANA, "select * from reach_of($1)", [await slug(BEN)]), [{ via: "sms", linkedin: null }]); assert.deepEqual(await as(KID, "select via from reach_of($1)", [await slug(BEN)]), [{ via: "email" }]); assert.equal((await as(ANA, "select * from reach_of($1)", [await slug(KID)])).length, 0);
  await assert.rejects(as(BEN, "update contact_prefs set phone='+15550100001'"), /permission denied/);
  for (const t of ["deliveries", "phone_codes", "phone_sends", "contact_mutes"]) await assert.rejects(as(ANA, "select * from " + t), /permission denied/);
  for (const f of ["claim_deliveries(5)", "relay_inbound(gen_random_uuid(), gen_random_uuid(), 'x', 'email', 'x')", "check_phone_code(gen_random_uuid(), 'x')"]) await assert.rejects(as(ANA, "select " + f), /permission denied/);
});
test("db: texts need a confirmed number, and codes run out", async () => {
  await assert.rejects(as(BEN, "select set_contact('sms')"), /Confirm your number/); await assert.rejects(as(KID, "select set_contact('sms')"), /over 18/);
  const start = async (u: string) => (await one<{ r: string | null }>("select start_phone_code($1,'+15550104477','h') r", [u])).r, check = async (u: string, h: string) => (await one<{ r: string | null }>("select check_phone_code($1,$2) r", [u, h])).r;
  assert.match((await start(KID))!, /over 18/); assert.equal(await start(BEN), null); assert.match((await start(BEN))!, /Wait a minute/); for (let i = 0; i < 5; i++) assert.match((await check(BEN, "no"))!, /match/); assert.match((await check(BEN, "h"))!, /Too many/);
  await db.exec("update phone_sends set at = now() - interval '2 minutes'"); await start(BEN); assert.equal(await check(BEN, "h"), null); assert.equal((await one<{ via: string }>("select via from contact_prefs where profile_id=$1", [BEN])).via, "sms");
  await start(ANA); assert.equal(await check(ANA, "h"), null); assert.deepEqual(await one("select via, phone from contact_prefs where profile_id=$1", [BEN]), { via: "email", phone: null }, "a number moves to whoever holds it now");
});
test("db: members can't claim a message came by email, and a block ends it for both", async () => {
  const c = await ask(ANA, BEN); await as(BEN, "select answer_connection($1,true)", [c]); await assert.rejects(as(ANA, "insert into messages (connection_id,sender,body,via) values ($1,$2,'x','email')", [c, ANA]), /permission denied/);
  await assert.rejects(as(CAT, "select set_mute($1,'blocked')", [c]), /not found/); await as(BEN, "select set_mute($1,'blocked')", [c]); await assert.rejects(as(ANA, "insert into messages (connection_id,sender,body) values ($1,$2,'x')", [c, ANA]), /has ended/);
  await assert.rejects(as(BEN, "select request_connection($1,'connect','x')", [await slug(ANA)]), /Member not found/); await as(BEN, "select set_mute($1,null)", [c]); await as(ANA, "insert into messages (connection_id,sender,body) values ($1,$2,'x')", [c, ANA]);
});
test("flow: request by email, answer by reply, and no address crosses over", async () => {
  await textOn(BEN, "+15550104477"); const c = await ask(ANA, BEN, "connect", "Were you there for the typhoon?");
  for (const [i, u] of [ANA, BEN].entries()) { const r = await one<{ id: string }>("insert into results (series,activity,year,kind,event,school,src,state) values ('far-east','wrestling',2015,'individual',$1,'ej-king-middle-high','x','approved') returning id", ["Boys 12" + i + " lb"]); await db.query("insert into result_claims (result_id,profile_id,solo,state) values ($1,$2,true,'approved')", [r.id, u]); }
   await sendDue(srv, { by: ANA, now: noon }); await sendDue(srv, { now: noon });
  assert.equal(out.length, 1, "sent once"); assert.equal(texts().length, 0, "first contact is never a text"); const m = mailTo(BEN)[0]; assert.ok(m.key); assert.equal(m.body.subject, "From one E.J. King kid to another"); assert.match(m.body.text, /What you share:\n- You both went to E\.J\. King MHS/); assert.match(m.body.text, /You were both at 2015 Far East wrestling for E\.J\. King MHS/); assert.doesNotMatch(JSON.stringify(m.body), /ana@example/);
  const got = mail({ to: [m.body.reply_to], text: "Yes! Write to ben@example.com\n\nOn Tue, Dec 29, 2026 at 9:14 AM Ana <x@y.z> wrote:\n> Hi", attachments: 1 }); assert.equal(await takeEmail(srv, got), "stored"); assert.equal(await takeEmail(srv, got), "repeat");
  assert.equal((await one<{ state: string }>("select state from connections where id=$1", [c])).state, "accepted"); const back = mailTo(ANA); assert.equal(back.length, 1); assert.match(back[0].body.text, /Yes! Write to \[address hidden\]/); assert.match(back[0].body.text, /attachment was left out/); assert.doesNotMatch(JSON.stringify(back[0].body), /ben@example|5550104477/); assert.equal(back[0].body.subject, "Re: " + m.body.subject); assert.notEqual(back[0].body.reply_to, m.body.reply_to);
  assert.deepEqual((await as<{ vias: string[] }>(ANA, "select vias from my_threads()"))[0].vias, ["email", "email"]);
});
test("flow: wrong sender, early reply, vacation note and muted thread", async () => {
  const c = await ask(ANA, BEN), ben = maskedAddress(makeToken(c, "to", S), "in.x.org"), ana = maskedAddress(makeToken(c, "from", S), "in.x.org"), count = async () => (await one<{ n: number }>("select count(*)::int n from messages")).n;
  assert.equal(await takeEmail(srv, mail({ to: [ben], from: "x@evil.org" })), "other_address"); assert.equal(mailTo(BEN).length, 1, "the owner is told, not the stranger"); assert.equal(out.length, 1); assert.equal(await takeEmail(srv, mail({ to: [ben], dmarc: "fail" })), "other_address");
  assert.equal(await takeEmail(srv, mail({ to: [ana], from: mailOf[ANA] })), "waiting"); assert.equal(await takeEmail(srv, mail({ to: [ben], headers: { "Auto-Submitted": "auto-replied" } })), "auto"); assert.equal(await takeEmail(srv, mail({ to: ["reply+" + "0".repeat(57) + "@in.x.org"] })), "no_token");
  assert.equal(await count(), 1); assert.equal((await one<{ state: string }>("select state from connections")).state, "pending");
  await as(BEN, "select answer_connection($1,true)", [c]); await as(BEN, "select set_mute($1,'muted')", [c]); out = []; await as(ANA, "insert into messages (connection_id,sender,body) values ($1,$2,'again')", [c, ANA]); await sendDue(srv, {}); assert.equal(mailTo(BEN).length, 0); assert.equal(await count(), 2); assert.match(mailTo(ANA)[0].body.text, /Ben said yes/);
});
test("flow: texts after yes, held at night, email when the text is refused, STOP ends them", async () => {
  await textOn(BEN, "+15550104477"); const c = await ask(ANA, BEN); await sendDue(srv, {}); await as(BEN, "select answer_connection($1,true)", [c]); await sendDue(srv, {}); out = [];
  const say = (b: string) => as(ANA, "insert into messages (connection_id,sender,body) values ($1,$2,$3)", [c, ANA, b]); await say("Night"); await sendDue(srv, { now: night }); assert.equal(out.length, 0);
  await db.exec("update deliveries set not_before = now() where state='pending'"); await sendDue(srv, { now: noon }); assert.equal(texts().length, 1); assert.equal(texts()[0].body.To, "+15550104477"); assert.equal(await takeSms(srv, { id: "SM1", from: "+15550104477", body: "On my way", media: 0 }), ""); assert.match(mailTo(ANA)[0].body.text, /On my way/); assert.doesNotMatch(JSON.stringify(mailTo(ANA)), /5550104477/);
  assert.equal(await takeSms(srv, { id: "SM2", from: "+15559999999", body: "hi", media: 0 }), ""); out = []; refuse = "twilio"; await say("Day"); await sendDue(srv, { now: noon }); assert.equal(mailTo(BEN).length, 1); refuse = "";
  await takeSms(srv, { id: "SM3", from: "+15550104477", body: "stop", media: 0 }); out = []; await say("After"); await sendDue(srv, { now: noon }); assert.equal(texts().length, 0); assert.equal(mailTo(BEN).length, 1);
});
test("flow: a failed email is tried again, once", async () => {
  await ask(ANA, BEN); refuse = "resend"; assert.deepEqual(await sendDue(srv, {}), { sent: 0, later: 0, failed: 1 }); refuse = ""; await sendDue(srv, {}); assert.equal(out.length, 0, "not before its time"); await db.exec("update deliveries set not_before = now()"); await sendDue(srv, {}); await sendDue(srv, {}); assert.equal(out.length, 1);
});
test("flow: a thread with a minor is email only, first name only, and says moderators can read it", async () => {
  await textOn(ANA, "+15550104477"); await ask(KID, ANA, "mentor", "How did you choose?"); await sendDue(srv, {}); const m = mailTo(ANA)[0]; assert.doesNotMatch(JSON.stringify(m.body), /Surname|King|kid@example/); assert.match(m.body.text, /Moderators can read it/);
  assert.equal(await takeEmail(srv, mail({ from: mailOf[ANA], to: [m.body.reply_to], text: "I liked maths." })), "stored"); const k = mailTo(KID)[0]; assert.match(k.body.text, /Moderators can read it/);
  await takeEmail(srv, mail({ from: mailOf[KID], to: [k.body.reply_to], text: "Thank you!\nKid Surname" })); assert.equal(texts().length, 0); assert.equal(mailTo(ANA).length, 2); assert.doesNotMatch(JSON.stringify(mailTo(ANA)[1].body), /Surname/);
});
