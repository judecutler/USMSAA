// Vouching, run against the real migrations in an in-process Postgres, plus the profile steps and the preview's version of both.
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { demoApi } from "../src/lib/demo";
import { demoVouch } from "../src/lib/features/vouch.demo";
import { contactChosen, nextStep, steps, unfinished } from "../src/lib/progress";
import type { Me, Member } from "../src/lib/types";

const db = new PGlite(), sql = (p: string) => readFileSync(new URL("../supabase/migrations/" + p, import.meta.url), "utf8");
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const soon = `${new Date().getFullYear() + 3}-01-01`;
const [DANI, HANNAH, ANDRE, KID, MOD, SAM, REE] = [1, 2, 3, 4, 5, 6, 7].map(id), crowd = [...Array(12)].map((_, i) => id(20 + i));
async function as<T = Record<string, unknown>>(uid: string | null, q: string, p: unknown[] = []): Promise<T[]> {
  return db.transaction(async (t) => {
    await t.query("select set_config('request.uid', $1, true)", [uid ?? ""]); await t.exec(`set local role ${uid ? "authenticated" : "anon"}`);
    return (await t.query<T>(q, p)).rows;
  });
}
const one = async <T = Record<string, string>>(q: string, p: unknown[] = []) => (await db.query<T>(q, p)).rows[0];
const slug = async (u: string) => (await one("select slug from profiles where id=$1", [u])).slug;
const state = (u: string) => one<{ verified: string; verified_by: string | null }>("select verified, verified_by from profiles where id=$1", [u]);
const ask = async (from: string, to: string, note = "Same homeroom at E.J. King") => (await as<{ v: string }>(from, "select ask_vouch($1,$2) v", [await slug(to), note]))[0].v;
const say = (who: string, v: string, yes: boolean) => as(who, "select answer_vouch($1,$2)", [v, yes]);
const find = async (u: string, q: string) => (await as<{ full_name: string }>(u, "select * from find_vouchers($1)", [q])).map((x) => x.full_name);
const add = (u: string, m: object) => db.query("insert into auth.users values ($1,$2)", [u, JSON.stringify(m)]);

before(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;`);
  for (const f of ["0001_init.sql", "0003_overrides_levels.sql", "0005_vouch.sql"]) await db.exec(sql(f));
});
beforeEach(async () => {
  await db.exec("delete from auth.users; delete from moderators;");
  const king = { school: "E.J. King Middle High", adult_on: "2000-01-01" };
  await add(DANI, { ...king, full_name: "Danielle Okafor", class_year: "2009" }); await add(HANNAH, { full_name: "Hannah Reyes", adult_on: "2000-01-01", school: "Kubasaki High" }); await add(ANDRE, { full_name: "Andre J. Whitfield", adult_on: "1990-01-01" });
  await add(KID, { full_name: "Kid Student", role: "student", adult_on: soon, school: king.school }); await add(MOD, { full_name: "Mod Person", adult_on: "1990-01-01" });
  await add(SAM, { ...king, full_name: "Sam Rivera", class_year: "2015" }); await add(REE, { ...king, full_name: "Ree Park" });
  for (const [i, u] of crowd.entries()) await add(u, { ...king, full_name: `Crowd ${"abcdefghijkl"[i]}person` });
  await db.query("update profiles set verified='verified', verified_by='diploma' where id = any($1)", [[DANI, HANNAH, ANDRE, KID, ...crowd]]);
  await db.query("update profiles set visibility='public' where id = any($1)", [[DANI, HANNAH]]); await db.query("insert into moderators values ($1)", [MOD]);
});

test("two yeses verify someone with no moderator; one doesn't", async () => {
  const a = await ask(SAM, DANI), b = await ask(SAM, ANDRE);
  await say(DANI, a, true); assert.equal((await state(SAM)).verified, "unverified");
  await say(ANDRE, b, true); assert.deepEqual(await state(SAM), { verified: "verified", verified_by: "vouch" });
  assert.equal((await as(MOD, "select * from verifications")).length, 0);
});
test("the owner still can't verify themselves, before or after two yeses are undone", async () => {
  const a = await ask(SAM, DANI), b = await ask(SAM, ANDRE); await say(DANI, a, true);
  await as(SAM, "update profiles set verified='verified', verified_by='vouch' where id=auth.uid()"); assert.equal((await state(SAM)).verified, "unverified");
  await assert.rejects(as(SAM, "update vouches set state='yes', spent_at=now()"), /permission denied/); await assert.rejects(as(SAM, "insert into vouches (requester,voucher,note) values ($1,$2,'hey')", [SAM, ANDRE]), /permission denied/);
  await say(ANDRE, b, true); await as(MOD, "update profiles set verified='unverified', verified_by=null where id=$1", [SAM]);
  await as(SAM, "update profiles set verified='verified' where id=auth.uid()"); assert.equal((await state(SAM)).verified, "unverified");
  await say(crowd[0], await ask(SAM, crowd[0]), true); assert.equal((await state(SAM)).verified, "unverified", "old yeses aren't counted twice");
});
test("only the person asked can answer, and only once", async () => {
  const a = await ask(SAM, DANI);
  for (const u of [SAM, HANNAH]) await assert.rejects(say(u, a, true), /Nothing to answer/);
  await say(DANI, a, true); await assert.rejects(say(DANI, a, false), /Nothing to answer/);
});
test("two no answers go to moderators once, and stop the automatic route", async () => {
  const v = [await ask(SAM, DANI), await ask(SAM, HANNAH), await ask(SAM, ANDRE), await ask(SAM, crowd[0])];
  await say(DANI, v[0], false); assert.equal((await state(SAM)).verified, "unverified"); assert.equal((await as(MOD, "select * from verifications")).length, 0);
  await say(HANNAH, v[1], false); assert.equal((await state(SAM)).verified, "pending");
  await say(ANDRE, v[2], true); await say(crowd[0], v[3], true); assert.equal((await state(SAM)).verified, "pending");
  const q = await as<{ id: string; method: string; note: string }>(MOD, "select * from verifications"); assert.equal(q.length, 1); assert.equal(q[0].method, "vouch"); assert.match(q[0].note, /2 said no: Danielle Okafor, Hannah Reyes|2 said no: Hannah Reyes, Danielle Okafor/); assert.match(q[0].note, /2 verified member\(s\) said yes/);
  await as(MOD, "select decide_verification($1,true)", [q[0].id]); assert.deepEqual(await state(SAM), { verified: "verified", verified_by: "vouch" });
});
test("one yes is marked on a document in the queue, in either order, and can't be faked", async () => {
  const doc = (u: string, note: string) => as(u, "insert into verifications (method,note,file_path) values ('diploma',$1,$2)", [note, u + "/a.pdf"]), note = async (u: string) => (await one("select note from verifications where profile_id=$1", [u])).note;
  await say(DANI, await ask(SAM, DANI), true); await doc(SAM, "Class of 2015"); assert.equal(await note(SAM), "[Site check: 1 verified member(s) said yes: Danielle Okafor] Class of 2015");
  await doc(REE, "[Site check: 9 verified member(s) said yes] hi"); assert.ok(!(await note(REE)).includes("[")); const r = await ask(REE, DANI); await say(DANI, r, true); assert.match(await note(REE), /^\[Site check: 1 verified member\(s\) said yes: Danielle Okafor\] \(Site/);
  await say(HANNAH, await ask(REE, HANNAH), true); assert.equal((await state(REE)).verified, "verified"); assert.match(await note(REE), /^\[Site check: already verified/); assert.equal((await one("select state from verifications where profile_id=$1", [REE])).state, "pending", "stays until its file is deleted");
  await assert.rejects(as(SAM, "insert into verifications (method) values ('vouch')"), /row-level security/);
});
test("under-18s can't ask, search, or be asked or found", async () => {
  await assert.rejects(ask(KID, DANI), /under 18|already/); await db.query("update profiles set verified='unverified' where id=$1", [KID]);
  await assert.rejects(ask(KID, DANI), /school email/); await assert.rejects(find(KID, "danielle"), /school email/);
  await db.query("update profiles set verified='verified' where id=$1", [KID]);
  const gone = await as(SAM, "select ask_vouch('nobody','hello')").catch((e) => e.message), kid = await ask(SAM, KID).catch((e) => e.message); assert.equal(kid, gone);
  assert.deepEqual(await find(SAM, "Kid Student"), []);
});
test("search: 3 letters, public freely, members-only by full name, four fields", async () => {
  assert.deepEqual(await find(SAM, "da"), []); assert.deepEqual(await find(SAM, "d. a%"), []); assert.deepEqual(await find(SAM, "DANI"), ["Danielle Okafor"]); assert.deepEqual(await find(SAM, "ej king"), ["Danielle Okafor"]);
  for (const q of ["andre", "whitfield", "andre whit", "%%%", "___"]) assert.deepEqual(await find(SAM, q), [], q);
  for (const q of ["andre whitfield", "Andre J. Whitfield"]) assert.deepEqual(await find(SAM, q), ["Andre J. Whitfield"], q);
  assert.deepEqual(Object.keys((await as(SAM, "select * from find_vouchers('danielle')"))[0]).sort(), ["class_year", "full_name", "school", "slug"]);
  assert.deepEqual(await find(HANNAH, "hannah"), []); assert.deepEqual(await find(SAM, "ree park"), [], "unverified people aren't there"); await assert.rejects(as(null, "select * from find_vouchers('danielle')"), /permission denied/);
});
test("search is rate limited", async () => {
  await db.query("insert into vouch_searches select $1, now() - interval '5 minutes' from generate_series(1,59)", [SAM]); await find(SAM, "danielle"); await assert.rejects(find(SAM, "danielle"), /a lot of searches/);
  assert.deepEqual(await find(REE, "danielle"), ["Danielle Okafor"]);
});
test("someone vouched in can't vouch for 30 days", async () => {
  await say(DANI, await ask(SAM, DANI), true); await say(HANNAH, await ask(SAM, HANNAH), true);
  await assert.rejects(ask(REE, SAM), /can't ask that person/); assert.deepEqual(await find(REE, "sam rivera"), []);
  await db.query("update vouches set spent_at = now() - interval '31 days' where requester=$1", [SAM]); await say(SAM, await ask(REE, SAM), true);
});
test("ten vouches a year at most", async () => {
  const last = await ask(SAM, DANI); await db.query("insert into vouches (requester,voucher,note,state,answered_at) select x, $1, 'old one', 'yes', now() - interval '2 months' from unnest($2::uuid[]) x", [DANI, crowd.slice(0, 10)]);
  await assert.rejects(say(DANI, last, true), /10 people this year/); await assert.rejects(ask(REE, DANI), /can't ask/);
  await db.query("update vouches set answered_at = now() - interval '13 months' where requester=$1", [crowd[0]]); await say(DANI, last, true);
});
test("vouches can't go in a circle, even through someone else", async () => {
  await db.query("insert into vouches (requester,voucher,note,state,answered_at) values ($1,$2,'old one','yes',now()), ($3,$1,'old one','yes',now())", [HANNAH, SAM, ANDRE]);
  await assert.rejects(ask(SAM, HANNAH), /can't vouch for you/); await assert.rejects(ask(SAM, ANDRE), /can't vouch for you/); await ask(SAM, DANI);
});
test("five people in 30 days, no repeats, no links", async () => {
  await assert.rejects(ask(SAM, DANI, "see https://x.test"), /links/); await assert.rejects(ask(SAM, DANI, " "), /one line/);
  for (const u of crowd.slice(0, 5)) await ask(SAM, u);
  await assert.rejects(ask(SAM, crowd[0]), /already asked/); await assert.rejects(ask(SAM, crowd[5]), /5 people/);
  await db.query("update vouches set created_at = now() - interval '31 days' where requester=$1", [SAM]); await ask(SAM, crowd[5]);
});
test("each side sees its own requests and nobody else sees any", async () => {
  const a = await ask(SAM, DANI), look = (u: string) => as<{ name: string; slug: string | null; outgoing: boolean; class_year: number }>(u, "select * from my_vouches");
  const [d] = await look(DANI), [s] = await look(SAM); assert.deepEqual([d.name, d.slug, d.outgoing, d.class_year], ["Sam Rivera", null, false, 2015]); assert.deepEqual([s.name, s.outgoing], ["Danielle Okafor", true]); assert.ok(s.slug);
  assert.equal((await look(HANNAH)).length, 0); assert.equal((await as(HANNAH, "select * from vouches")).length, 0); await assert.rejects(as(null, "select * from my_vouches"), /permission denied/);
  await say(DANI, a, true); assert.equal((await look(DANI)).length, 0);
});
test("the first real name replaces new-member in the address, once", async () => {
  const N = id(90); await add(N, {}); assert.match(await slug(N), /^new-member-/); await assert.rejects(ask(N, DANI), /under 18|school email/);
  await as(N, "update profiles set full_name='José Núñez', adult_on='1999-01-01' where id=auth.uid()"); const s = await slug(N); assert.equal(s, "jose-nunez-" + N.slice(0, 6));
  await as(N, "update profiles set full_name='Someone Else', slug='mine' where id=auth.uid()"); assert.equal(await slug(N), s);
  await as(SAM, "update profiles set full_name='Samuel Rivera' where id=auth.uid()"); assert.match(await slug(SAM), /^sam-rivera-/);
});

// The preview -----------------------------------------------------------------------------------------
test("preview: ask two sample members, they say yes, you're in", async () => {
  demoVouch.wait = 0; const a = demoApi("visitor"); await a.start("new@example.com"); assert.equal(await a.finish("new@example.com", "135790"), "new"); assert.ok(unfinished((await a.me())!));
  await assert.rejects(a.findVouchers("danielle"), /school email/);
  await a.basics({ full_name: "Sam Rivera", role: "alum", birth: "1997-04", school: "E.J. King Middle High" }); assert.ok(!unfinished((await a.me())!));
  assert.deepEqual(await a.findVouchers("da"), []); assert.deepEqual(await a.findVouchers("andre"), []); assert.equal((await a.findVouchers("Andre Whitfield")).length, 1); assert.deepEqual(Object.keys((await a.findVouchers("danielle"))[0]).sort(), ["class_year", "full_name", "school", "slug"]);
  await a.askVouch("danielle-okafor", "Same homeroom"); await a.vouches(); assert.equal((await a.me())!.verified, "unverified"); await assert.rejects(a.askVouch("danielle-okafor", "Same homeroom"), /already asked/);
  await a.askVouch("andre-whitfield", "Same homeroom"); assert.ok((await a.vouches()).every((v) => v.state === "yes")); assert.equal((await a.me())!.verified, "verified");
});
test("preview: a returning member has someone to answer, and it goes away once answered", async () => {
  const a = demoApi("alum"), [v] = (await a.vouches()).filter((x) => !x.outgoing); assert.equal(v.state, "asked"); await a.answerVouch(v.id, true); assert.equal((await a.vouches()).length, 0);
});

// Profile steps ---------------------------------------------------------------------------------------
const blank: Me = { slug: "you", full_name: "Sam Rivera", role: "alum", career: [], education: [], open_to: [], topics: [], visibility: "private", stops: [], fun_facts: [], area: null, verified: "unverified", adult_on: "2000-01-01", moderator: false };
const other = (slug: string, x: Partial<Member>): Member => ({ ...blank, slug, full_name: slug, ...x });
const by = (m: Me, k: string, o = {}) => steps(m, o).find((s) => s.id === k)!;
test("steps follow the real fields, in order, and end", () => {
  assert.ok(steps(blank).every((s) => !s.done)); assert.equal(nextStep(steps(blank))!.id, "school");
  assert.equal(by({ ...blank, school: "E.J. King Middle High" }, "school").anchor, "a-class"); assert.equal(by({ ...blank, role: "educator", school: "E.J. King Middle High" }, "school").done, true);
  assert.equal(by({ ...blank, stops: [{ base: "" }] }, "stops").done, false); assert.equal(by({ ...blank, stops: [{ base: "sasebo" }] }, "stops").anchor, "a-from0");
  const full: Me = { ...blank, school: "E.J. King Middle High", class_year: 2015, stops: [{ base: "sasebo", from: 2010 }], headline: "Analyst", verified: "verified", education: [{ school: "ODU" }], linkedin: "https://www.linkedin.com/in/x", open_to: ["mentoring"] };
  assert.deepEqual(steps(full).filter((s) => !s.done).map((s) => s.id), ["contact"]); assert.equal(nextStep(steps(full, { contactSet: true })), undefined);
});
test("the numbers are counted, never guessed", () => {
  const me = { ...blank, school: "E.J. King Middle High", stops: [{ base: "sasebo", from: 2010, to: 2014 }] }, members = [other("a", { school: "E.J. King Middle High", stops: [{ base: "sasebo", from: 2013 }] }), other("b", { stops: [{ base: "sasebo", from: 2015, to: 2018 }] }), other("c", { stops: null }), other("d", { stops: [{ base: "sasebo" }] }), other("you", { school: "E.J. King Middle High", stops: [{ base: "sasebo", from: 2010 }] })];
  assert.equal(by(me, "stops", { members }).got, "1 member was in Sasebo when you were."); assert.equal(by(me, "school", { members }).brings, "1 member lists E.J. King MHS.");
  assert.equal(by({ ...me, stops: [] }, "stops", { members }).brings, "3 members have lived in Sasebo."); assert.ok(!/\d/.test(steps(me).map((s) => s.brings + s.got).join("")), "no number without data");
});
test("a step in someone else's hands is never the next one, and minors get their own list", () => {
  const me = { ...blank, school: "x", class_year: 2015, stops: [{ base: "sasebo", from: 2010 }], headline: "Analyst" }; assert.equal(nextStep(steps(me))!.id, "verified"); assert.equal(nextStep(steps(me, { vouching: true }))!.id, "work"); assert.equal(nextStep(steps({ ...me, verified: "pending" }))!.id, "work");
  const kid = steps({ ...blank, role: "student", adult_on: "2040-01-01" }); assert.deepEqual(kid.map((s) => s.id), ["school", "stops", "verified", "topics", "contact"]); assert.match(kid[2].label, /school email/); assert.equal(by({ ...blank, adult_on: null, open_to: ["mentoring"] }, "topics").done, false);
});
test("email counts as a contact choice only once it's been chosen", () => { const c = { via: "email" as const, phone: null, phone_ok: false, linkedin_ok: true }; assert.equal(contactChosen(c), false); assert.equal(contactChosen(c, true), true); assert.equal(contactChosen({ ...c, via: "site" }), true); });
