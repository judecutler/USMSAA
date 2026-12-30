// Service hours and varsity letters, in the database and in the preview.
import { before, test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync, readdirSync } from "node:fs"; import { PGlite } from "@electric-sql/pglite";
import { demoApi } from "../src/lib/demo"; import { demoHours } from "../src/lib/features/hours.demo"; import { lettersOf } from "../src/components/Letters"; import type { ArchiveRow } from "../src/lib/archive";
const db = new PGlite(), dir = new URL("../supabase/", import.meta.url), sql = (p: string) => readFileSync(new URL(p, dir), "utf8"), id = (n: number) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`, [ANA, KID, BEN, TIM] = [1, 2, 3, 4].map(id), C = id(50), F = id(51), S = id(52);
const as = <T = Record<string, unknown>>(u: string | null, q: string, p: unknown[] = []) => db.transaction(async (t) => { await t.query("select set_config('request.uid', $1, true)", [u ?? ""]); await t.exec(`set local role ${u ? "authenticated" : "anon"}`); return (await t.query<T>(q, p)).rows; });
const log = (u: string | null, c: string, m: number, d = "current_date") => as(u, `select log_hours($1, ${d}, $2)`, [c, m]), mine = (u: string) => as<{ id: string; state: string; mine: boolean }>(u, "select * from my_hours");
before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to anon, authenticated; create table auth.users (id uuid primary key, raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
  for (const f of readdirSync(new URL("migrations", dir)).sort()) if (!f.startsWith("0002")) await db.exec(sql("migrations/" + f));
  for (const [u, n, d] of [[ANA, "Ana Alum", "1998-01-01"], [KID, "Kid Student", `${new Date().getFullYear() + 2}-01-01`], [BEN, "Ben Brat", "1990-01-01"], [TIM, "Tim Third", "1990-01-01"]]) await db.query("insert into auth.users values ($1,$2)", [u, JSON.stringify({ full_name: n, adult_on: d, role: "alum" })]);
  await db.exec("update profiles set verified='verified'"); await db.query("insert into connections (id, from_id, to_id, kind, state, created_at) values ($1,$2,$3,'mentor','accepted', now() - interval '10 days'), ($4,$5,$3,'connect','accepted', now()), ($6,$7,$3,'speak','pending', now())", [C, KID, ANA, F, BEN, S, TIM]);
});
test("hours: only the adult who was asked can log time, inside the limits", async () => {
  await assert.rejects(log(null, C, 30), /permission denied/); await assert.rejects(log(KID, C, 30), /over 18/); await assert.rejects(log(TIM, C, 30), /when someone asked you/); await assert.rejects(log(ANA, F, 30), /when someone asked you/); await assert.rejects(log(ANA, S, 30), /isn't open/);
  await assert.rejects(log(ANA, C, 5), /10 minutes/); await assert.rejects(log(ANA, C, 600), /8 hours/); await assert.rejects(log(ANA, C, 30, "current_date + 5"), /Pick a day/); await assert.rejects(log(ANA, C, 30, "current_date - 60"), /Pick a day/); await log(ANA, C, 45);
});
test("hours: nothing counts until the other person says yes, and nobody confirms their own", async () => {
  const [h] = await mine(ANA); assert.equal(h.state, "asked"); await assert.rejects(as(ANA, "select answer_hours($1, true)", [h.id]), /Nothing to answer/); await assert.rejects(as(TIM, "select answer_hours($1, true)", [h.id]), /Nothing to answer/); assert.equal((await mine(TIM)).length, 0);
  assert.equal((await mine(KID))[0].mine, false); await as(KID, "select answer_hours($1, true)", [h.id]); assert.equal((await mine(ANA))[0].state, "yes"); await assert.rejects(log(ANA, C, 480), /already on your record/); await assert.rejects(as(KID, "select answer_hours($1, false)", [h.id]), /Nothing to answer/);
  for (const q of ["select * from service_hours", "insert into service_hours (helper, kind, day, minutes, state) values (auth.uid(), 'mentor', current_date, 480, 'yes')", "update service_hours set state='yes'"]) await assert.rejects(as(ANA, q), /permission denied/);
});
test("hours: the record outlives the other person's account and never names them", async () => {
  await db.query("delete from auth.users where id=$1", [KID]); const [h] = await mine(ANA); assert.equal(h.state, "yes"); assert.ok(!JSON.stringify(h).includes("Kid"));
});
test("letters: a member picks their own, twelve at most, and nothing but activity ids", async () => {
  await as(ANA, "update profiles set sports='{volleyball,track}' where id=auth.uid()"); await db.query("update profiles set visibility='public' where id=$1", [ANA]); assert.deepEqual((await as<{ sports: string[] }>(null, "select sports from directory"))[0].sports, ["volleyball", "track"]);
  await assert.rejects(as(ANA, "update profiles set sports='{\"http://x.com\"}' where id=auth.uid()"), /check constraint/); await assert.rejects(as(ANA, "update profiles set sports=array_fill('golf'::text, array[13]) where id=auth.uid()"), /check constraint/);
});
test("letters: a medal needs a claimed result, and the best one leads", () => {
  const r = (activity: string, place: number, year: number, slug: string) => ({ id: activity + year, activity, place, year, series: "far-east", kind: "team", state: "approved", claims: [{ slug, name: "x" }] }) as unknown as ArchiveRow;
  const l = lettersOf({ slug: "a", sports: ["golf", "track"] }, [r("track", 3, 2008, "a"), r("track", 1, 2007, "a"), r("golf", 1, 2007, "b"), r("soccer", 2, 2009, "a"), r("golf", 5, 2009, "a")]);
  assert.deepEqual(l.map((x) => [x.activity, x.best?.place ?? null, x.more]), [["track", 1, 1], ["soccer", 2, 0], ["golf", null, 0]]);
});
test("hours: the preview keeps the same rules", async () => {
  demoHours.wait = 0; const a = demoApi("alum"), t = new Date().toISOString().slice(0, 10), before = (await a.hours()).length; await assert.rejects(a.logHours("c1", t, 30), /isn't open/); await assert.rejects(a.logHours("c3", t, 5), /10 minutes/); await a.logHours("c3", t, 30); const l = await a.hours(); assert.equal(l.length, before + 1); assert.equal(l[0].state, "yes"); await assert.rejects(a.logHours("c3", t, 60), /already/); await assert.rejects(demoApi("student").logHours("c3", t, 30), /over 18/);
});
