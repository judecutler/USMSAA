// The attacks that worked before 0009, run against every migration together, with the open default grants a Supabase project starts with.
import { before, test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync, readdirSync } from "node:fs"; import { PGlite } from "@electric-sql/pglite";
const db = new PGlite(), dir = new URL("../supabase/", import.meta.url), sql = (p: string) => readFileSync(new URL(p, dir), "utf8");
const id = (n: number) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`, [ANA, KID, MOD, OUT, KAY] = [1, 2, 3, 4, 5].map(id), NOW = new Date().getFullYear();
const as = <T = Record<string, unknown>>(u: string | null, q: string, p: unknown[] = []) => db.transaction(async (t) => { await t.query("select set_config('request.uid', $1, true)", [u ?? ""]); await t.exec(`set local role ${u ? "authenticated" : "anon"}`); return (await t.query<T>(q, p)).rows; });
before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
  for (const f of readdirSync(new URL("migrations", dir)).sort()) if (!f.startsWith("0002")) await db.exec(sql("migrations/" + f)); // 0002 needs Supabase's own storage schema
  await db.exec(sql("seed.sql")); await db.exec(sql("seed-archive.sql"));
  for (const [u, full_name, adult_on] of [[ANA, "Ana Alum", "1998-01-01"], [KID, "Kid Student", `${NOW + 2}-01-01`], [MOD, "Mod Person", "1990-01-01"], [OUT, "Out Sider", "1990-01-01"], [KAY, "K Student", "1990-01-01"]]) await db.query("insert into auth.users values ($1,$2)", [u, JSON.stringify({ full_name, adult_on, role: "alum", school: "E.J. King Middle High" })]);
  await db.query("update profiles set verified='verified' where id <> $1", [OUT]); await db.query("insert into moderators values ($1)", [MOD]);
  await db.query("insert into results (id, series, activity, year, kind, event, school, name, src, state) values ('hid','far-east','track',$1,'individual','Boys 400 m','ej-king-middle-high','Kid Student','test','approved')", [NOW]);
});
test("locks: a guess at a hidden name gets the same answer right or wrong", async () => {
  const say = async (n: string) => (await as<{ s: string }>(ANA, "select suggest_fix('result','hid','name',$1)->>'state' s", [n]))[0].s; assert.equal(await say("Kid Student"), await say("Someone Else"));
});
test("locks: an adult who shares a last name and initial can't bring a hidden name out", async () => {
  await as(KAY, "select claim_result('hid')"); assert.equal((await as(null, "select name from results_public where id='hid'"))[0].name, null);
});
test("locks: a verified member's new name waits for a moderator, and typing the old one back cancels it", async () => {
  const see = async () => (await as<{ full_name: string; asked_name: string | null }>(ANA, "select full_name, asked_name from profiles where id=auth.uid()"))[0], set = (n: string) => as(ANA, "update profiles set full_name=$1 where id=auth.uid()", [n]);
  await set("Principal Jane Doe"); assert.deepEqual(await see(), { full_name: "Ana Alum", asked_name: "Principal Jane Doe" }); await set("Ana Alum"); assert.equal((await see()).asked_name, null);
  await set("Ana Married"); await as(MOD, "update profiles set full_name=asked_name, asked_name=null where id=$1", [ANA]); assert.deepEqual(await see(), { full_name: "Ana Married", asked_name: null });
  await assert.rejects(as(ANA, "update profiles set role='educator' where id=auth.uid()"), /moderator/); await as(OUT, "update profiles set asked_name='x' where id=auth.uid()"); assert.equal((await as(OUT, "select asked_name from profiles where id=auth.uid()"))[0].asked_name, null);
});
test("locks: profile text can't carry links, trackers or the wrong shape", async () => {
  await as(OUT, "update profiles set school=$1, photo_url='https://evil.example/p.gif' where id=auth.uid()", ["Closed. Sign in at https://evil-login.example/verify\n" + "x".repeat(200)]);
  const p = (await as<{ school: string; photo_url: string | null }>(OUT, "select school, photo_url from profiles where id=auth.uid()"))[0]; assert.ok(p.school.length <= 80 && !/https|\.example|\n/.test(p.school)); assert.equal(p.photo_url, null);
  await assert.rejects(as(OUT, "update profiles set career='5' where id=auth.uid()"), /shape/);
});
test("locks: one school address verifies one account, with five tries", async () => {
  const ask = (u: string, h = "right") => db.query("insert into email_codes (profile_id,email,code_hash,expires_at) values ($1,'t@dodea.edu',$2, now() + interval '9 minutes') on conflict (profile_id) do update set tries=0", [u, h]), end = async (u: string, h: string) => (await db.query<{ r: string | null }>("select finish_school_code($1,'t@dodea.edu','mh',$2) r", [u, h])).rows[0].r;
  await ask(OUT); for (let i = 0; i < 5; i++) assert.match((await end(OUT, "wrong"))!, /match/); assert.match((await end(OUT, "right"))!, /Too many/); await ask(OUT); assert.equal(await end(OUT, "right"), null);
  await ask(KAY); assert.match((await end(KAY, "right"))!, /another account/); await assert.rejects(as(OUT, "select finish_school_code(auth.uid(),'a','b','c')"), /permission denied/);
});
test("locks: who posted, who is a minor, and the server's own functions stay out of reach", async () => {
  for (const q of ["select is_adult(gen_random_uuid())", "select author from posts", "select reporter from scholarship_reports", "select * from email_codes", "select * from fix_votes", "select settle_fixes()"]) for (const u of [null, ANA]) await as(u, q).then((r) => assert.equal(r.length, 0, q), (e) => assert.match(String(e), /permission denied/, q));
});
