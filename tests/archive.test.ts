// The archive's rules, first as plain functions, then in the preview, then in the real database.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Result, StoredResult } from "../src/lib/archive-types";
import { activities, archiveApi, checkRow, claimants, cleanEvent, comparable, compKey, couldBe, covers, fitsSchool, holder, mayName, memberWins, nameMatches, parseCompKey, parseMark, parseTable, podiums, recordBook, ruleFor, schoolTitles, tidy, type ArchiveRow, type Row } from "../src/lib/archive";
import { archive } from "../src/data/archive";
import { archiveSeed } from "../scripts/make-archive-seed";
import { demoApi } from "../src/lib/demo";
import { schoolById } from "../src/data/schools";

const KING = "ej-king-middle-high", KIN = "nile-c-kinnick-high", KAD = "kadena-high", NOW = new Date().getFullYear(), TODAY = `${NOW}-07-01`;
let n = 0;
const res = (x: Partial<ArchiveRow>): ArchiveRow => ({ id: "t" + ++n, series: "far-east", activity: "track", year: 2010, kind: "individual", school: KING, src: "test", state: "approved", ...x });

test("marks are read as times, feet and inches, metres or counts", () => {
  const v = (s: string, u?: "time" | "distance" | "count") => parseMark(s, u)?.value;
  assert.equal(v("4:32.10"), 272.1); assert.equal(v("1:02:03"), 3723); assert.equal(v("52.3", "time"), 52.3); assert.equal(v("11.21s"), 11.21); assert.equal(v("4:75"), undefined);
  assert.equal(v("38-6"), 11.7348); assert.equal(v("38' 6\""), 11.7348); assert.equal(v("38-6 1/2"), 11.7475); assert.equal(v("162 ft"), 49.3776); assert.equal(v("11.73 m"), 11.73); assert.equal(v("11.73", "distance"), 11.73);
  assert.equal(v("38-14"), undefined); assert.equal(v("98"), 98); assert.equal(v("1,204 points"), 1204); assert.equal(v("4:32", "distance"), undefined); assert.equal(v("windy"), undefined); assert.equal(parseMark(null), null);
});
test("a faster time and a longer throw both compare as better, and an impossible mark never counts", () => {
  const c = (event: string, mark: string) => comparable({ activity: "track", event, mark });
  assert.ok(c("Boys 1600 m", "4:20.0")! > c("Boys 1600 m", "4:32.10")!); assert.ok(c("Girls shot put", "38-6")! > c("Girls shot put", "11.0 m")!); assert.equal(c("Boys 1600 m", "1:20"), null); assert.equal(c("Boys discus", "990 ft"), null);
});
test("different spellings of an event become one", () => {
  for (const s of ["Girls 1600", "girls 1,600-meter run", "Girls' 1600m", "Women's 1600 metres"]) assert.equal(cleanEvent(s, "track"), "Girls 1600 m", s);
  assert.equal(cleanEvent("Boys 4 x 100 relay"), "Boys 4x100 m relay"); assert.equal(cleanEvent("boys 120 lbs"), "Boys 120 lb"); assert.equal(cleanEvent("120", "wrestling"), "120 lb"); assert.equal(cleanEvent("Boys Shot Put"), "Boys shot put"); assert.equal(cleanEvent("Best delegate"), "Best delegate");
  assert.equal(ruleFor("track", "Boys 100 m hurdles")?.name, "100 m hurdles"); assert.equal(ruleFor("track", "Boys 100 m")?.name, "100 m");
});
test("tournament keys go both ways and fit in an address", () => {
  const k = compKey({ series: "far-east", activity: "cross-country", year: 2023 }); assert.equal(k, "far-east-cross-country-2023"); assert.deepEqual(parseCompKey(k), { series: "far-east", activity: "cross-country", year: 2023 }); assert.equal(parseCompKey("euros"), null);
  for (const a of activities) assert.match(a.id, /^[a-z0-9-]+$/);
});
test("a tournament page groups teams by division and events in order, from the same rows", () => {
  const w = (x: Partial<ArchiveRow>) => res({ activity: "wrestling", ...x });
  const p = podiums([w({ kind: "team", division: "II", place: 1 }), w({ kind: "team", division: "I", place: 2, school: KAD }), w({ kind: "team", division: "I", place: 1, school: KIN }), w({ event: "Boys 215 lb", place: 1 }), w({ event: "Boys 101 lb", place: 2 }), w({ event: "Boys 101 lb", place: 1 }), w({ event: "Boys 101 lb", place: 5 }), w({ event: "Boys heavyweight", place: 1 }), w({ kind: "award", event: "Outstanding wrestler" }), w({ year: 2011, event: "Boys 101 lb", place: 1 }), w({ state: "pending", event: "Boys 108 lb", place: 1 })], "far-east-wrestling-2010");
  assert.deepEqual(p.teams.map((t) => [t.division, ...t.rows.map((r) => r.school)]), [["I", KIN, KAD], ["II", KING]]); assert.deepEqual(p.events.map((e) => e.event), ["Boys 101 lb", "Boys 215 lb", "Boys heavyweight"]); assert.deepEqual(p.events[0].rows.map((r) => r.place), [1, 2]); assert.equal(p.events[0].rest.length, 1); assert.equal(p.awards.length, 1); assert.equal(p.total, 9);
});
test("school titles are team wins; individual wins are counted beside them", () => {
  const t = schoolTitles([res({ kind: "team", activity: "basketball", event: "Girls", place: 1, year: 2024 }), res({ kind: "team", activity: "basketball", event: "Boys", place: 1, year: 2017 }), res({ kind: "team", activity: "basketball", place: 2 }), res({ event: "Boys 100 m", place: 1 }), res({ kind: "team", event: "Boys 4x100 m relay", place: 1 }), res({ kind: "team", activity: "basketball", place: 1, state: "pending" })], KING);
  assert.deepEqual(t.map((x) => [x.activity, x.titles.map((r) => r.year), x.golds]), [["basketball", [2017, 2024], 0], ["track", [], 2]]);
});
test("the record book is whatever is best, with ties, from any source", () => {
  const e = "Girls 1600 m", b = recordBook([res({ event: e, mark: "5:42.90", year: 2012 }), res({ event: "girls 1600 meters", mark: "5:30", year: 2019, series: null }), res({ event: e, mark: "5:30.00", year: 2015 }), res({ event: e, mark: "0:50", year: 2016 }), res({ event: e, mark: "5:01", state: "pending" }), res({ event: e, mark: "4:59", school: KIN }), res({ event: "Boys long jump", mark: "18-2" }), res({ event: "Boys long jump", mark: "5.60 m", year: 2011 })], KING);
  assert.deepEqual(b.map((x) => [x.event, x.holders.map((h) => h.year)]), [["Boys long jump", [2011]], ["Girls 1600 m", [2015, 2019]]]);
});
test("a name shows five years on, or once an adult has claimed it, and never for a shared result", () => {
  assert.equal(mayName({ year: NOW - 5 }, TODAY), true); assert.equal(mayName({ year: NOW - 4 }, TODAY), false);
  const by = { slug: "a", name: "Ann Lee" }; assert.equal(mayName({ year: NOW, claimed_by: by }, TODAY), true); assert.equal(mayName({ year: NOW, claimed_by: by, kind: "team" }, TODAY), false);
  assert.equal(holder(res({ year: NOW, name: "Ann Lee" }), TODAY), null); assert.equal(holder(res({ year: NOW, claimed_by: by }), TODAY), "Ann Lee"); assert.equal(holder(res({ year: 2010, name: "A. Lee" }), TODAY), "A. Lee");
});
const NAMES: [string, string | null, boolean][] = [["Tomás Herrera", "T. Herrera", true], ["Tomas Herrera", "TOMÁS HERRERA", true], ["Tom Herrera", "Tomas Herrera", false], ["Jordan Ellis", "Jordan Ellis Jr.", true], ["Jordan Ellis", "Ellis", false], ["Jordan Ellis", "Sam Poe and J. Ellis", true], ["Jordan Ellis", "Sam Poe / Kim Ellis", false], ["Mary-Kate O'Neil", "Mary Kate ONeil", true], ["Jordan", "Jordan Ellis", false], ["Jordan Ellis", null, false]];
test("names match on surname and first name or initial", () => { for (const [m, s, want] of NAMES) assert.equal(nameMatches(m, s), want, `${m} / ${s}`); });
test("people are only offered results they could have had a part in", () => {
  const me = { full_name: "Jordan Ellis", school: "E.J. King Middle High", class_year: 2021, stops: [{ base: "guam", from: 2009, to: 2013 }] };
  assert.equal(fitsSchool(me, { school: KING, year: 2018 }), true); assert.equal(fitsSchool(me, { school: KING, year: 2016 }), false); assert.equal(fitsSchool(me, { school: "guam-high", year: 2012 }), true); assert.equal(fitsSchool(me, { school: null, year: 2018 }), false);
  assert.equal(couldBe(me, res({ year: 2020, name: "Someone Else" })), false); assert.equal(couldBe(me, res({ year: 2020, name: "J. Ellis" })), true); assert.equal(couldBe(me, res({ year: 2020 })), true); assert.equal(couldBe(me, res({ year: 2020, claimed_by: { slug: "x", name: "X" } })), false); assert.equal(couldBe(me, res({ year: 2020, mine: true })), false);
});
const row = (x: Partial<Row>): Row => ({ series: "far-east", activity: "track", year: 2010, kind: "individual", event: "Boys 1600 m", place: 1, school: KING, mark: "4:32.10", src: "Yearbook, p. 40", ...x });
test("the checks find impossible marks, unknown schools and activities, repeats and conflicts", () => {
  const f = (x: Partial<Row>, have: StoredResult[] = []) => checkRow(row(x), have, TODAY).map((p) => p.field + (p.stop ? "!" : ""));
  assert.deepEqual(f({}), []); assert.deepEqual(f({ mark: "2:10" }), ["mark"]); assert.deepEqual(f({ mark: "fast" }), ["mark"]); assert.deepEqual(f({ activity: "quidditch" }), ["activity"]); assert.deepEqual(f({ school: null, school_text: "Hogwarts" }), ["school"]); assert.deepEqual(f({ school: "nope" }), ["school!"]); assert.deepEqual(f({ year: NOW + 1 }), ["year!"]); assert.deepEqual(f({ src: "" }), ["src!"]); assert.deepEqual(f({ event: null }), ["event!"]); assert.deepEqual(f({ series: null, mark: null }), ["mark!"]);
  const have = [res({ event: "Boys 1600 m", place: 1, mark: "4:32.1" })]; assert.deepEqual(f({}, have), ["school!"]); assert.deepEqual(f({ school: KIN }, have), ["school"]); assert.deepEqual(f({ year: 2011 }, have), []); assert.deepEqual(f({ division: "I" }, have), []);
  assert.deepEqual(f({ school: null, school_text: "ASIJ", place: 3 }, [res({ school: null, school_text: "ASIJ", year: 1999 })]), []);
});
test("pasted lines, tables and headings become rows", () => {
  const lines = parseTable("Division I\nTeam standings\n1. Kinnick 98\n2. Kadena 81.5 pts\n\nBoys 1600 meters\n1. Sam Poe, King, 4:32.10\n2. Lee Ray (Zama) 4:40.0\nGirls shot put: 1. Ann Lee, E.J. King, 31-4.5; 2. Bo Kim, Perry, 30-1");
  assert.deepEqual(lines.map((r) => [r.kind, r.division, r.event, r.place, r.school, r.name, r.mark]), [["team", "I", null, 1, KIN, null, "98"], ["team", "I", null, 2, KAD, null, "81.5 pts"], ["individual", "I", "Boys 1600 m", 1, KING, "Sam Poe", "4:32.10"], ["individual", "I", "Boys 1600 m", 2, "zama-middle-high", "Lee Ray", "4:40.0"], ["individual", "I", "Girls shot put", 1, KING, "Ann Lee", "31-4.5"], ["individual", "I", "Girls shot put", 2, "mc-perry-high", "Bo Kim", "30-1"]]);
  const w = parseTable("120: Sam Poe, Kinnick, def. Lee Ray, Kadena, 5-2"); assert.deepEqual(w.map((r) => [r.event, r.place, r.school, r.name, r.note]), [["120 lb", 1, KIN, "Sam Poe", "5-2"], ["120 lb", 2, KAD, "Lee Ray", null]]);
  const a = parseTable("Best delegate: Ann Lee, E.J. King"); assert.deepEqual([a[0].kind, a[0].event, a[0].name, a[0].school], ["award", "Best delegate", "Ann Lee", KING]);
  const csv = parseTable('Year,Sport,Gender,Event,Place,Name,School,Time\n2011,Track,F,1600,1,"Lee, Ann",EJ King,5:30.1\n2011,Track,F,1600,2,,ASIJ,5:40'); assert.deepEqual(csv.map((r) => [r.year, r.activity, r.event, r.place, r.name, r.school, r.school_text, r.mark]), [[2011, "track", "Girls 1600 m", 1, "Lee, Ann", KING, null, "5:30.1"], [2011, "track", "Girls 1600 m", 2, null, null, "ASIJ", "5:40"]]);
  assert.equal(parseTable("Place\tTeam\tPoints\n1\tKing\t40")[0].school, KING); assert.deepEqual(parseTable(""), []); assert.deepEqual(parseTable("hello there"), []);
});

test("the published archive is clean: known schools and activities, no repeats, no recent names, a source on every row", () => {
  assert.ok(archive.length); assert.equal(new Set(archive.map((r) => r.id)).size, archive.length); const kept: Record<string, Row[]> = {};
  for (const r of archive) {
    assert.ok(activities.some((a) => a.id === r.activity), `${r.id}: ${r.activity} is not in the registry`); assert.ok(r.school ? schoolById(r.school) : r.school_text, r.id); assert.match(r.src, /^https?:\/\//, r.id);
    assert.ok(!r.name || r.year <= NOW - 5, `${r.id} names someone who could be under 18`);
    const same = (kept[compKey(r)] ??= []), twin = same.find((x) => covers(x, r) && covers(r, x)); assert.ok(!twin || r.kind !== "team", `${r.id} repeats ${(twin as Result)?.id}`); same.push(r);
  }
});

// The preview -------------------------------------------------------------------------------------
const me = async (p: Parameters<typeof demoApi>[0]) => { const api = demoApi(p); return { api, rows: (await api.results()) as ArchiveRow[] }; };
test("preview: invented members never sit on a named row, and are marked", async () => {
  const { rows } = await me("alum"), held = rows.filter((r) => claimants(r).length); assert.ok(held.length);
  for (const r of held) { assert.equal(r.kind, "team"); assert.equal(r.name ?? null, null); assert.match(claimants(r)[0].name, /invented/); } assert.ok(memberWins(rows, claimants(held[0])[0].slug).length);
});
test("preview: a member's row waits, a moderator's goes in, and a repeat is turned back", async () => {
  const a = await me("alum"), r = row({ year: 1971, event: "Boys 800 m", mark: "2:01.0" }); assert.deepEqual(await a.api.addResults([r]), { added: 0, review: 1, problems: [] });
  const mine = ((await a.api.results()) as ArchiveRow[]).filter((x) => x.year === 1971 && x.activity === "track"); assert.deepEqual(mine.map((x) => x.state), ["pending"]); assert.equal(recordBook(mine, KING).length, 0); assert.match((await a.api.addResults([r])).problems[0], /already sent/);
  const m = await me("moderator"); assert.equal((await m.api.addResults([r])).added, 1); assert.match((await m.api.addResults([r])).problems[0], /already in the archive/); await assert.rejects(demoApi("visitor").addResults([r]), /Sign in/);
});
test("preview: claiming, undoing, asking for a name to come off, and the moderator's say", async () => {
  const { api } = await me("moderator"); await api.addResults([row({ year: 1972, event: "Boys 800 m", mark: "2:01.0", name: "Pat Roe" }), row({ year: NOW, event: "Boys 800 m", mark: "2:02.0", name: "Kim Doe", note: "Kim Doe won it" })]);
  const get = async (y: number) => ((await api.results()) as ArchiveRow[]).find((x) => x.year === y && x.activity === "track" && x.event === "Boys 800 m" && x.src.startsWith("Yearbook"))!;
  assert.equal((await get(1972)).name, "Pat Roe"); const recent = await get(NOW); assert.equal(recent.name, null); assert.equal(recent.note, null);
  assert.equal(await api.claim(recent.id), "review"); assert.equal((await get(NOW)).claim_state, "pending"); await api.unclaim(recent.id); assert.equal((await get(NOW)).mine, false);
  await api.claim(recent.id); const q = (await api.queue()).find((x) => x.type === "claim" && x.title.startsWith("Site moderator"))!; await api.decide(q, true); assert.equal((await get(NOW)).claim_state, "approved");
  await archiveApi(api).hideName((await get(1972)).id); assert.equal((await get(1972)).name, null);
});

// The database ------------------------------------------------------------------------------------
const db = new PGlite(), sql = (p: string) => readFileSync(new URL("../supabase/" + p, import.meta.url), "utf8"), uid = (i: number) => `00000000-0000-4000-8000-0000000000${String(i).padStart(2, "0")}`;
const [ANA, BEN, KID, NEW, MOD, JAY, PRI] = [1, 2, 3, 4, 5, 6, 7].map(uid);
async function as<T = Record<string, unknown>>(u: string | null, q: string, p: unknown[] = []): Promise<T[]> {
  return db.transaction(async (t) => { await t.query("select set_config('request.uid', $1, true)", [u ?? ""]); await t.exec(`set local role ${u ? "authenticated" : "anon"}`); return (await t.query<T>(q, p)).rows; });
}
type Sent = { added: number; review: number; problems: string[] };
const send = async (u: string, ...rows: Row[]) => (await as<{ r: Sent }>(u, "select submit_results($1) r", [JSON.stringify(rows.map(tidy))]))[0].r;
const claim = async (u: string, id: string) => (await as<{ r: string }>(u, "select claim_result($1) r", [id]))[0].r;
const see = async (u: string | null, id: string) => (await as<ArchiveRow>(u, "select * from results_public where id=$1", [id]))[0];
const put = async (x: Partial<ArchiveRow>) => { const r = res(x); await db.query("insert into results (id,series,activity,year,kind,division,event,place,school,name,mark,note,src,state) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)", [r.id, r.series, r.activity, r.year, r.kind, r.division ?? null, r.event ?? null, r.place ?? null, r.school, r.name ?? null, r.mark ?? null, r.note ?? null, r.src, r.state]); return r.id; };
before(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to anon, authenticated; create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;`);
  for (const f of ["0001_init", "0003_overrides_levels", "0004_archive"]) await db.exec(sql(`migrations/${f}.sql`)); await db.exec(archiveSeed());
  const add = async (u: string, full_name: string, adult_on: string | null, x: object = {}) => { await db.query("insert into auth.users values ($1,$2)", [u, JSON.stringify({ full_name, role: "alum", ...(adult_on ? { adult_on } : {}), school: "E.J. King Middle High", ...x })]); };
  await add(ANA, "Ana Lópes", "1998-01-01", { class_year: 2012 }); await add(BEN, "Ben Brat", "1999-01-01", { class_year: NOW }); await add(KID, "Kid Student", `${NOW + 1}-01-01`, { class_year: NOW + 1 }); await add(NEW, "New Person", "1990-01-01"); await add(MOD, "Mod", "1990-01-01"); await add(JAY, "Jay Lopes", "1999-01-01", { school: "Kadena High", class_year: 2012 }); await add(PRI, "Pri Vate", "2000-01-01", { class_year: NOW });
  await db.query("update profiles set verified='verified' where id = any($1)", [[ANA, BEN, KID, JAY, PRI]]); await db.query("update profiles set visibility='public' where id = any($1)", [[ANA, BEN]]); await db.query("insert into moderators values ($1)", [MOD]);
});
test("database: SQL and TypeScript agree on names, marks and events", async () => {
  for (const [m, s, want] of NAMES) assert.equal((await db.query<{ r: boolean }>("select archive_name_match($1,$2) r", [m, s])).rows[0].r, want, `${m} / ${s}`);
  for (const [raw, u] of [["4:32.10", "time"], ["1:02:03", "time"], ["52.3", "time"], ["4:75", "time"], ["11.2h", "time"], ["38-6", "distance"], ["38' 6\"", "distance"], ["38’ 6”", "distance"], ["38-6 1/2", "distance"], ["38-14", "distance"], ["162 ft", "distance"], ["11.73 m", "distance"], ["11.73", "distance"], ["x", "distance"], ["40-2.25 (wind)", "distance"]] as const)
    assert.equal(+((await db.query<{ v: string | null }>("select archive_mark($1,$2) v", [raw, u])).rows[0].v ?? NaN), parseMark(raw, u)?.value ?? NaN, raw);
  const pairs = [...new Set(archive.filter((r) => r.event).map((r) => r.activity + "|" + r.event))];
  for (const p of pairs) { const [a, e] = p.split("|"), r = (await db.query<{ j: { match: string } | null }>("select archive_rule($1,$2) j", [a, e])).rows[0].j; assert.equal(r?.match, ruleFor(a, e)?.match, p); }
});
test("database: the seed holds every published result, once, and running it again changes nothing", async () => {
  await db.exec(archiveSeed()); assert.equal((await as(null, "select id from results_public")).length, archive.length);
});
test("database: nobody reads the tables themselves, and nobody calls the helpers", async () => {
  for (const t of ["results", "result_claims", "result_files", "result_name_requests", "archive_renamed", "archive_schools"]) for (const u of [null, ANA, MOD]) await assert.rejects(as(u, "select * from " + t), /permission denied/, t);
  await assert.rejects(as(ANA, "insert into results (activity,year,kind,school,src,state) values ('track',2010,'team',$1,'x','approved')", [KING]), /permission denied/);
  await assert.rejects(as(ANA, "select archive_name_match('a b','a b')"), /permission denied/); await assert.rejects(as(null, "select submit_results('[]')"), /permission denied/); await assert.rejects(as(null, "select * from archive_waiting"), /permission denied/); assert.equal((await as(ANA, "select * from archive_waiting")).length, 0);
});
test("database: recent names and members' notes are held back from everyone, older ones shown", async () => {
  const old = await put({ year: NOW - 5, name: "Old Name", event: "Boys 100 m" }), now = await put({ year: NOW - 4, name: "Young Name", event: "Boys 100 m" });
  assert.equal((await see(null, old)).name, "Old Name"); for (const u of [null, ANA, NEW, MOD]) { const r = await see(u, now); assert.equal(r.name, null); assert.ok(!JSON.stringify(r).includes("Young")); }
});
test("database: a member's row waits; the same row from a second member approves it", async () => {
  await assert.rejects(send(NEW, row({})), /Verify your account/); const r = row({ year: 1981, mark: "4:32.10", name: "Al Ray" });
  assert.deepEqual(await send(ANA, r), { added: 0, review: 1, problems: [] }); assert.equal((await as(null, "select 1 from results_public where year=1981 and mark='4:32.10'")).length, 0); assert.equal((await as(ANA, "select 1 from results_public where year=1981 and mark='4:32.10' and state='pending'")).length, 1);
  assert.match((await send(ANA, r)).problems[0], /already sent/); assert.equal((await send(BEN, { ...r, mark: "4:31.10" })).added, 0, "a different mark is not the same row");
  assert.deepEqual(await send(BEN, { ...r, mark: "4:32.1", event: "boys 1600 meters", name: "AL RAY" }), { added: 1, review: 0, problems: [] }); assert.equal((await as(null, "select 1 from results_public where year=1981 and mark='4:32.10'")).length, 1); assert.match((await send(JAY, r)).problems[0], /already in the archive/);
});
test("database: two members can't approve a row the checks don't like, and a moderator can", async () => {
  const r = row({ year: 1982, mark: "1:10.0" }); await send(ANA, r); assert.equal((await send(BEN, r)).added, 0); const w = (await as<{ id: string; checks: string[]; type: string }>(MOD, "select * from archive_waiting where year=1982 and type='result'")); assert.equal(w.length, 1); assert.match(w[0].checks[0], /Not a possible mark/);
  await assert.rejects(as(ANA, "select decide_result($1,true)", [w[0].id]), /moderators only/); await as(MOD, "select decide_result($1,false)", [w[0].id]); assert.equal((await as(ANA, "select 1 from results_public where year=1982 and mark='1:10.0'")).length, 0); await assert.rejects(as(MOD, "select decide_result($1,true)", [w[0].id]), /already reviewed/);
  const c = row({ year: 1981, school: KAD, mark: "4:30.0" }); await send(ANA, c); assert.equal((await send(BEN, c)).added, 0, "another school already holds that place");
  assert.equal((await send(MOD, row({ year: 1983 }))).added, 1); assert.deepEqual((await send(ANA, row({ year: 1984, school: "nope" }), row({ year: 1800 }), row({ year: 1984, src: "" }))).problems.map((p) => p.slice(0, 5)), ["Row 1", "Row 2", "Row 3"]);
});
test("database: sending guesses never tells anyone whether a hidden name is right", async () => {
  await put({ year: NOW, event: "Boys 400 m", place: 1, name: "Secret Kid", mark: "50.0" }); await put({ year: NOW, kind: "award", activity: "mun", event: "Best delegate", name: "Secret Kid" });
  const guess = async (x: Partial<Row>, u = ANA) => send(u, row({ year: NOW, ...x })), a = { event: "Boys 400 m", mark: "50.0" }, b = { kind: "award" as const, activity: "mun", event: "Best delegate", place: null, mark: null };
  assert.deepEqual(await guess({ ...a, name: "Secret Kid" }), await guess({ ...a, name: "Wrong Kid" })); assert.deepEqual(await guess({ ...b, name: "Secret Kid" }), await guess({ ...b, name: "Wrong Kid" })); assert.equal((await guess({ ...b, name: "Secret Kid" }, BEN)).added, 0, "a likely repeat goes to a moderator");
});
test("database: a claim is approved when name and school fit, and otherwise a moderator decides", async () => {
  const mine = await put({ year: 2011, name: "A. Lopes", event: "Girls 100 m" }), wrongSchool = await put({ year: 2011, name: "J. Lopes", event: "Boys 100 m" }), wrongYear = await put({ year: 2003, name: "Ana Lopes", event: "Girls 100 m" });
  await assert.rejects(claim(NEW, mine), /Verify your account/); assert.equal(await claim(ANA, mine), "yours"); assert.equal(await claim(ANA, mine), "yours"); assert.equal(await claim(JAY, wrongSchool), "review"); assert.equal(await claim(ANA, wrongYear), "review");
  const v = await see(null, mine); assert.equal(v.claimed_by?.name, "Ana Lópes"); assert.equal(v.mine, false); assert.equal((await see(ANA, mine)).mine, true); assert.equal((await see(null, wrongSchool)).claimed_by, null); assert.equal((await see(JAY, wrongSchool)).claim_state, "pending");
  await as(ANA, "select unclaim_result($1)", [mine]); assert.equal((await see(null, mine)).claimed_by, null);
});
test("database: one person per individual result; a moderator can move it", async () => {
  const id = await put({ year: 2011, name: "Ana Lopes", event: "Girls 200 m" }); assert.equal(await claim(ANA, id), "yours"); assert.equal(await claim(BEN, id), "review");
  const w = (await as<{ id: string; holder: string }>(MOD, "select * from archive_waiting where type='claim' and result_id=$1", [id]))[0]; assert.equal(w.holder, "Ana Lópes"); await assert.rejects(as(BEN, "select decide_claim($1,true)", [w.id]), /moderators only/);
  await as(MOD, "select decide_claim($1,true)", [w.id]); assert.equal((await see(null, id)).claimed_by?.name, "Ben Brat"); await assert.rejects(claim(ANA, id), /already looked/); await as(ANA, "select unclaim_result($1)", [id]); await assert.rejects(claim(ANA, id), /already looked/);
});
test("database: a team win can belong to several people", async () => {
  const id = await put({ year: 2011, kind: "team", activity: "basketball", event: "Girls", place: 1 }); for (const u of [ANA, BEN]) assert.equal(await claim(u, id), "review"); for (const w of await as<{ id: string }>(MOD, "select id from archive_waiting where type='claim' and result_id=$1", [id])) await as(MOD, "select decide_claim($1,true)", [w.id]);
  const v = await see(null, id); assert.deepEqual(v.claims?.map((c) => c.name).sort(), ["Ana Lópes", "Ben Brat"]); assert.equal(v.claimed_by, null); assert.equal(memberWins([v], v.claims![0].slug).length, 1);
});
test("database: an adult's claim shows a recent name, but only to people who can see that member", async () => {
  const pub = await put({ year: NOW, name: "Ben Brat", event: "Boys 100 m" }), priv = await put({ year: NOW, name: "Pri Vate", event: "Girls 100 m" }); assert.equal(await claim(BEN, pub), "yours"); assert.equal(await claim(PRI, priv), "yours");
  assert.equal((await see(null, pub)).name, "Ben Brat"); const out = await see(null, priv); assert.equal(out.name, null); assert.equal(out.claimed_by, null); assert.ok(!JSON.stringify(out).includes("Pri")); assert.equal((await see(ANA, priv)).name, "Pri Vate"); assert.equal((await see(NEW, priv)).name, null);
});
test("database: someone under 18 can claim, and is never shown, even on an old result", async () => {
  const now = await put({ year: NOW, name: "Kid Student", event: "Boys 200 m" }), old = await put({ year: NOW - 6, name: "Kid Student", event: "Boys 200 m" }); assert.equal(await claim(KID, now), "yours"); await claim(KID, old);
  for (const w of await as<{ id: string }>(MOD, "select id from archive_waiting where type='claim' and result_id=$1", [old])) await as(MOD, "select decide_claim($1,true)", [w.id]);
  for (const id of [now, old]) for (const u of [null, ANA, MOD]) { const r = await see(u, id); assert.equal(r.name, null); assert.equal(r.claimed_by, null); assert.ok(!JSON.stringify(r).includes("Kid")); } assert.equal((await see(KID, now)).mine, true);
});
test("database: someone who changed their name after being verified has their claims read by a person", async () => {
  const id = await put({ year: 2011, name: "Rich Winner", event: "Boys 400 m" }); await as(JAY, "update profiles set full_name='Rich Winner', school='E.J. King Middle High' where id=auth.uid()"); assert.equal(await claim(JAY, id), "review");
});
test("database: anyone can ask for a name to come off, and it stays off", async () => {
  const id = await put({ year: 1990, name: "Shy Person", event: "Boys 400 m" }); await as(null, "select hide_result_name($1,'please')", [id]); await as(null, "select hide_result_name($1)", [id]); assert.equal((await see(null, id)).name, "Shy Person", "a stranger can't remove it alone");
  const w = await as<{ id: string; why: string }>(MOD, "select * from archive_waiting where type='name' and result_id=$1", [id]); assert.equal(w.length, 1); await as(MOD, "select decide_name($1,true)", [w[0].id]); assert.equal((await see(null, id)).name, null);
  for (const u of [ANA, BEN]) assert.equal((await send(u, row({ year: 1990, event: "Boys 400 m", place: null, mark: null, name: "Shy Person" }))).added, 0, "two members can't put it back");
  assert.equal((await see(null, id)).name, null); assert.equal((await db.query<{ name: string | null }>("select name from results where id=$1", [id])).rows[0].name, null, "it is gone from storage too");
  const own = await put({ year: 2011, name: "Ana Lopes", event: "Girls 800 m" }); await claim(ANA, own); assert.equal((await as<{ r: string }>(ANA, "select hide_result_name($1) r", [own]))[0].r, "off"); assert.equal((await see(null, own)).name, null);
});
test("database: a file must be in your own folder, and only moderators finish it", async () => {
  await assert.rejects(as(ANA, "select submit_results('[]', $1)", [`${BEN}/x.pdf`]), /not in your folder/); await as(ANA, "select submit_results('[]', $1)", [`${ANA}/x.pdf`]);
  const w = (await as<{ id: string; path: string }>(MOD, "select * from archive_waiting where type='file'"))[0]; assert.equal(w.path, `${ANA}/x.pdf`); await assert.rejects(as(ANA, "select decide_result_file($1,true)", [w.id]), /moderators only/); assert.equal((await as<{ p: string }>(MOD, "select decide_result_file($1,true) p", [w.id]))[0].p, w.path);
});
