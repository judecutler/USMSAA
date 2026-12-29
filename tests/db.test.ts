// Runs the real migration in an in-process Postgres and checks each privacy rule from the outside, as each kind of user.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite(), sql = (p: string) => readFileSync(new URL("../supabase/" + p, import.meta.url), "utf8");
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [ANA, BEN, KID, NEW, MOD, SPY] = [1, 2, 3, 4, 5, 6].map(id);
async function as<T = Record<string, unknown>>(uid: string | null, q: string, p: unknown[] = []): Promise<T[]> {
  return db.transaction(async (t) => {
    await t.query("select set_config('request.uid', $1, true)", [uid ?? ""]);
    await t.exec(`set local role ${uid ? "authenticated" : "anon"}`);
    return (await t.query<T>(q, p)).rows;
  });
}
const slug = async (u: string) => (await db.query<{ slug: string }>("select slug from profiles where id=$1", [u])).rows[0].slug;
before(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;`);
  await db.exec(sql("migrations/0001_init.sql")); await db.exec(sql("migrations/0003_overrides_levels.sql")); await db.exec(sql("seed.sql"));
  const add = (u: string, m: object) => db.query("insert into auth.users values ($1, $2)", [u, JSON.stringify(m)]);
  await add(ANA, { full_name: "Ana Alum", role: "alum", adult_on: "1998-01-01" }); await add(BEN, { full_name: "Ben Brat", role: "alum", adult_on: "2001-01-01" });
  await add(KID, { full_name: "Kid Student", role: "student", adult_on: "2029-01-01" }); await add(NEW, { full_name: "New Person" }); await add(MOD, { full_name: "Mod", adult_on: "1990-01-01" }); await add(SPY, { full_name: "Spy", adult_on: "1990-01-01" });
  await db.query("update profiles set verified='verified' where id = any($1)", [[ANA, BEN, KID]]); await db.query("insert into moderators values ($1)", [MOD]);
  await db.query(`update profiles set visibility='public', stops='[{"base":"rota"}]', fun_facts='{"x"}', area='VA', open_to='{mentoring}' where id=$1`, [ANA]);
});
test("signed-out visitors see public profiles only, without bases, fun facts or area", async () => {
  const r = await as(null, "select * from directory"); assert.deepEqual(r.map((x) => x.full_name), ["Ana Alum"]);
  assert.equal(r[0].stops, null); assert.equal(r[0].fun_facts, null); assert.equal(r[0].area, null); assert.ok(!("adult_on" in r[0]));
});
test("an unverified account sees no more than a visitor", async () => { const r = await as(SPY, "select * from directory"); assert.equal(r.length, 1); assert.equal(r[0].stops, null); });
test("verified members see private profiles and bases, but never a minor", async () => {
  const r = await as(BEN, "select * from directory order by full_name"); assert.deepEqual(r.map((x) => x.full_name), ["Ana Alum", "Ben Brat"]); assert.ok(r[0].stops);
});
test("the profiles table shows only your own row, and nothing to visitors", async () => {
  assert.equal((await as(BEN, "select * from profiles")).length, 1); await assert.rejects(as(null, "select * from profiles"), /permission denied/);
});
test("members cannot verify or promote themselves, or edit others", async () => {
  await as(SPY, "update profiles set verified='verified', verified_by='diploma', slug='x' where id=auth.uid()");
  const p = (await db.query<{ verified: string; slug: string }>("select verified, slug from profiles where id=$1", [SPY])).rows[0]; assert.equal(p.verified, "unverified"); assert.notEqual(p.slug, "x");
  await assert.rejects(as(SPY, "insert into moderators values (auth.uid())"), /permission denied/);
  await as(SPY, "update profiles set full_name='Hacked' where id=$1", [ANA]); assert.equal((await db.query<{ full_name: string }>("select full_name from profiles where id=$1", [ANA])).rows[0].full_name, "Ana Alum");
  await assert.rejects(as(SPY, "select decide_verification(gen_random_uuid(), true)"), /moderators only/);
});
test("a minor cannot go public, or change their birth month to become an adult", async () => {
  await as(KID, "update profiles set visibility='public', adult_on='2000-01-01' where id=auth.uid()");
  const p = (await db.query<{ visibility: string; d: string }>("select visibility, adult_on::text d from profiles where id=$1", [KID])).rows[0]; assert.deepEqual(p, { visibility: "private", d: "2029-01-01" });
});
test("no birth month counts as a minor; under 13 is refused", async () => {
  await as(NEW, "update profiles set visibility='public' where id=auth.uid()"); assert.equal((await db.query<{ visibility: string }>("select visibility from profiles where id=$1", [NEW])).rows[0].visibility, "private");
  await assert.rejects(as(NEW, "update profiles set adult_on = current_date + 365*7 where id=auth.uid()"), /thirteen/);
});
test("adults cannot contact a minor, and get the same answer as for nobody", async () => {
  await assert.rejects(as(BEN, "select request_connection($1,'connect','hi')", [await slug(KID)]), /Member not found/); await assert.rejects(as(BEN, "select request_connection('nobody','connect','hi')"), /Member not found/);
  await assert.rejects(as(BEN, "insert into connections (from_id,to_id,kind) values ($1,$2,'connect')", [BEN, KID]), /permission denied/);
});
test("a minor can ask a mentor, who sees a first name; not a non-mentor", async () => {
  await assert.rejects(as(KID, "select request_connection($1,'mentor','hi')", [await slug(BEN)]), /under 18/); await assert.rejects(as(KID, "select request_connection($1,'connect','hi')", [await slug(ANA)]), /under 18/);
  await as(KID, "select request_connection($1,'mentor','How did you choose?')", [await slug(ANA)]);
  const c = (await as(ANA, "select * from my_connections"))[0]; assert.equal(c.name, "Kid"); assert.equal(c.slug, null); assert.equal(c.minor, true);
  await assert.rejects(as(ANA, "insert into messages (connection_id,sender,body) values ($1,$2,'early')", [c.id, ANA]), /row-level security/);
  await as(ANA, "select answer_connection($1,true)", [c.id]); await as(ANA, "insert into messages (connection_id,sender,body) values ($1,$2,'Hello')", [c.id, ANA]);
  assert.equal((await as(KID, "select * from messages")).length, 2); assert.equal((await as(BEN, "select * from messages")).length, 0); assert.equal((await as(MOD, "select * from messages")).length, 2);
});
test("verification goes unverified, pending, verified, through a moderator only", async () => {
  await as(SPY, "insert into verifications (method, note) values ('other','Lost in the evacuation')"); const st = async () => (await db.query<{ verified: string }>("select verified from profiles where id=$1", [SPY])).rows[0].verified;
  assert.equal(await st(), "pending"); assert.equal((await as(BEN, "select * from verifications")).length, 0);
  await assert.rejects(as(SPY, "insert into verifications (method) values ('dodea_email')"), /row-level security/); await assert.rejects(as(SPY, "insert into verifications (method, file_path) values ('diploma', $1)", [ANA + "/a.pdf"]), /row-level security/);
  const v = (await as(MOD, "select id from verifications"))[0]; await as(MOD, "select decide_verification($1,true)", [v.id]); assert.equal(await st(), "verified");
  await db.query("update profiles set verified='unverified' where id=$1", [SPY]);
});
test("boards need verification, history is public, and posts wait for a moderator", async () => {
  assert.ok((await as(null, "select * from posts")).every((p) => p.kind === "history")); assert.ok((await as(BEN, "select * from posts where kind='victory'")).length >= 5);
  await assert.rejects(as(SPY, "insert into posts (kind,base,title,body) values ('memory','rota','t','b')"), /row-level security/); await assert.rejects(as(BEN, "insert into posts (kind,base,title,body,state) values ('memory','rota','t','b','approved')"), /row-level security/);
  await as(BEN, "insert into posts (kind,base,title,body) values ('memory','rota','t','b')"); assert.equal((await as(ANA, "select * from posts where kind='memory'")).length, 0);
});
test("areas with fewer than five members are not reported", async () => { assert.equal((await as(null, "select * from area_counts")).length, 0); });
test("codes are out of reach of members", async () => { for (const t of ["email_codes", "used_school_emails"]) await assert.rejects(as(ANA, "select * from " + t), /permission denied/); });

test("override codes: moderators make them, they work once, and wrong ones are counted", async () => {
  await assert.rejects(as(BEN, "select make_override('let me in')"), /moderators only/); await assert.rejects(as(SPY, "select use_override($1,'x')", [SPY]), /permission denied/);
  const code = (await as<{ c: string }>(MOD, "select make_override('Spy, saw the yearbook') c"))[0].c; assert.match(code, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  const go = async (u: string, c: string) => (await as<{ r: boolean }>(u, "select redeem_override($1) r", [c]))[0].r, st = async (u: string) => (await db.query<{ verified: string; verified_by: string; d: string | null }>("select verified, verified_by, adult_on::text d from profiles where id=$1", [u])).rows[0];
  assert.equal(await go(SPY, "0000-0000-0000"), false); assert.equal((await st(SPY)).verified, "unverified");
  assert.equal(await go(SPY, code.toLowerCase().replace(/-/g, " ")), true); assert.deepEqual(await st(SPY), { verified: "verified", verified_by: "override", d: "1990-01-01" });
  assert.equal(await go(NEW, code), false); await as(SPY, "update profiles set verified_by='diploma', adult_on='1980-01-01' where id=auth.uid()"); assert.deepEqual(await st(SPY), { verified: "verified", verified_by: "override", d: "1990-01-01" });
  await db.query("delete from override_tries"); for (let i = 0; i < 10; i++) await go(NEW, "bad" + i); await assert.rejects(go(NEW, "bad"), /Too many/);
  assert.ok(!JSON.stringify(await as(MOD, "select * from override_codes")).includes(code)); assert.equal((await as(BEN, "select * from override_codes")).length, 0);
});
test("an override can reopen a mistyped birth month, but never the age rules", async () => {
  await db.query("update profiles set verified='unverified' where id=$1", [KID]); const code = (await as<{ c: string }>(MOD, "select make_override('Typed 2010 for 2001', true) c"))[0].c; await as(KID, "select redeem_override($1)", [code]);
  await assert.rejects(as(KID, "update profiles set adult_on = current_date + 365*7 where id=auth.uid()"), /thirteen/);
  await as(KID, "update profiles set adult_on='2019-01-01' where id=auth.uid()"); await as(KID, "update profiles set adult_on='2000-01-01' where id=auth.uid()"); assert.equal((await db.query<{ d: string }>("select adult_on::text d from profiles where id=$1", [KID])).rows[0].d, "2019-01-01");
});
test("a code on the join form verifies at sign-up, and a bad one doesn't stop anyone joining", async () => {
  const code = (await as<{ c: string }>(MOD, "select make_override('Join form') c"))[0].c;
  for (const [n, o, want] of [[7, code, "verified"], [8, "nonsense", "unverified"]] as const) { await db.query("insert into auth.users values ($1,$2)", [id(n), JSON.stringify({ full_name: "J " + n, adult_on: "1990-01-01", override: o })]); assert.equal((await db.query<{ verified: string }>("select verified from profiles where id=$1", [id(n)])).rows[0].verified, want); }
});
