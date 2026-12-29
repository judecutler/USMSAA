// Member corrections: the rules, what the bot reads, and the same rules run for real in Postgres.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { decide, delicate, flipped, normalise, tally, type Vote } from "../src/lib/corrections";
import { findImage, findValue, pageText, read, verdict } from "../src/lib/server/bots";
import { demoApi } from "../src/lib/demo";
import { storyKind } from "../src/components/NewsImage";
import { news } from "../src/data/news";

const now = new Date("2026-12-29T12:00:00Z"), ago = (d: number, h = 0) => new Date(+now - d * 864e5 - h * 36e5).toISOString();
const vote = (n: number, x: Partial<Vote> = {}): Vote => ({ who: "m" + n, at: ago(1), verified: ago(60), joined: ago(100 + n), ...x });
const base = { bot: null, current: "2027-01-30", proposed: "2027-01-31", now } as const, three = [vote(1), vote(2), vote(3)];
test("decide: the table of rules", () => {
  const row = (x: Partial<Parameters<typeof decide>[0]>) => { const d = decide({ ...base, votes: three, ...x }); return `${d.state} ${d.votes}/${d.need}`; };
  assert.equal(row({}), "applied 3/3"); assert.equal(row({ votes: three.slice(1) }), "open 2/3"); assert.equal(row({ votes: [] }), "open 0/3");
  assert.equal(row({ votes: three.slice(1), bot: "agrees" }), "applied 2/2"); assert.equal(row({ votes: [vote(1)], bot: "agrees" }), "open 1/2"); assert.equal(row({ votes: three.slice(1), bot: "unsure" }), "open 2/3");
  assert.equal(row({ bot: "disagrees" }), "review 3/3"); assert.equal(row({ votes: [vote(1)], bot: "disagrees" }), "review 1/3"); assert.equal(row({ votes: [], bot: "disagrees" }), "open 0/3");
  assert.equal(row({ field: "url" }), "review 3/3"); assert.equal(row({ hold: true }), "review 3/3"); assert.equal(row({ proposed: base.current }), "rejected 3/3");
});
test("votes that don't count: new accounts, old votes, repeats, and accounts that move together", () => {
  const n = (v: Vote[]) => tally(v, now).people;
  assert.equal(n([vote(1), vote(2), vote(3, { verified: ago(6) })]), 2); assert.equal(n([vote(1), vote(2), vote(3, { verified: ago(7) })]), 3); assert.equal(n([vote(1), vote(2), vote(3, { verified: null })]), 2);
  assert.equal(n([vote(1), vote(2), vote(3, { at: ago(31) })]), 2); assert.equal(n([vote(1), vote(1), vote(1)]), 1);
  assert.equal(n([vote(1, { vouchers: ["x", "y"] }), vote(2, { vouchers: ["y", "z"] }), vote(3)]), 2); assert.equal(n([vote(1, { joined: ago(50) }), vote(2, { joined: ago(50, 0.8) }), vote(3, { joined: ago(50, 1.6) })]), 1); assert.equal(n([vote(1, { joined: ago(50) }), vote(2, { joined: ago(50, 1.1) })]), 2);
  assert.equal(decide({ ...base, votes: [1, 2, 3].map((i) => vote(i, { vouchers: ["x"] })) }).state, "review");
});
test("a flip-flop and delicate results wait for a person", () => {
  const c = (before: string, after: string, d: number) => ({ before, after, at: ago(d) });
  assert.ok(flipped([c("a", "b", 10), c("b", "a", 2)])); assert.ok(!flipped([c("a", "b", 20), c("b", "a", 2)])); assert.ok(!flipped([c("a", "b", 10), c("b", "c", 2)]));
  assert.ok(!delicate("name", "Jon Smith", "John Smith")); assert.ok(delicate("name", "Jon Smith", "Ana Reyes")); assert.ok(delicate("name", null, "Ana Reyes")); assert.ok(delicate("name", "Jon Smith", "John Smith", { recent: true }));
  assert.ok(delicate("year", "2025", "2005", { name: "Jon Smith" })); assert.ok(!delicate("year", "2005", "2006", { name: "Jon Smith" })); assert.ok(!delicate("mark", "4:32", "4:31", { name: "Jon Smith" }));
});
test("one spelling per value", () => {
  const is = (f: string, raw: string, want: string) => assert.equal(normalise(f, raw, now), want), no = (f: string, raw: string, why: RegExp) => assert.throws(() => normalise(f, raw, now), why);
  for (const d of ["2027-01-31", "Jan. 31, 2027", "31 January 2027", "1/31/27", "January 31st, 2027"]) is("deadline", d, "2027-01-31");
  no("deadline", "2027-02-30", /full date/); no("deadline", "Jan 31", /full date/); no("deadline", "2029-01-05", /two years/); no("deadline", "", /Type/);
  is("amount", "2500", "$2,500"); is("amount", " $2500  (5 awards)", "$2,500 (5 awards)"); is("levels", "college, 12,11", "11,12,college"); no("levels", "13", /at least one/); no("overseas", "maybe", /four/); no("overseas", "toString", /four/);
  is("place", "1st", "1"); no("place", "0", /number/); is("year", "2004", "2004"); no("year", "2027", /1946/); is("school", "EJ King", "ej-king-middle-high"); no("school", "Hogwarts", /list/); is("event", "girls 1,600-meter run", "Girls 1600 m");
  no("who", "Apply at evil.com now", /links/); no("amount", "$5 www.x", /links/); is("who", "U.S. citizens with a 3.0 GPA", "U.S. citizens with a 3.0 GPA"); no("name", "<b>", /letters/); no("url", "http://a.org", /https/); no("id", "x", /can’t/);
});

const page = pageText(`<html><head><style>.x{}</style><script>var deadline="January 30, 2027"</script></head><body><nav><li>Home</li></nav><h1>Sea Service Scholarship</h1>
<p>The 2027 application opens December 1, 2026 and closes at 11:59 p.m. ET on <b>January 31, 2027</b>. Winners are notified by April 15, 2027.</p>
<table><tr><td>Recommendation letters</td><td>Feb. 5, 2027</td></tr><tr><td>Awards ceremony</td><td>May 20, 2027</td></tr></table>
<p>Each of 25 recipients is awarded $2,500. Past recipients have shared $1,250,000.</p><footer>Page updated November 3, 2026</footer></body></html>`);
test("the bot finds a deadline, and isn't fooled by the other dates on the page", () => {
  assert.ok(findValue(page, "deadline", "2027-01-31"));
  for (const d of ["2027-01-30", "2026-12-01", "2027-04-15", "2027-02-05", "2027-05-20", "2026-11-03", "2026-01-31", "2027-01-03"]) assert.ok(!findValue(page, "deadline", d), d);
  assert.equal(verdict(page, "deadline", "2027-01-30", "2027-01-31"), "agrees"); assert.equal(verdict(page, "deadline", "2027-01-31", "2027-04-15"), "disagrees"); assert.equal(verdict(page, "deadline", "2027-04-15", "2027-02-05"), "unsure"); assert.equal(verdict(page, "deadline", null, "2027-01-31"), "agrees");
});
test("dates in the forms people write", () => {
  const yes = (t: string) => assert.ok(findValue(pageText(t), "deadline", "2027-01-31"), t), no = (t: string) => assert.ok(!findValue(pageText(t), "deadline", "2027-01-31"), t);
  for (const t of ["Deadline: Jan. 31, 2027", "Apply by 31 January", "Applications are due 1/31/27", "Due 01/31/2027 at noon", "Deadline 2027-01-31", "Submit your essay no later than Sunday, January 31st, 2027.", "<h3>Application deadline</h3><p>January 31, 2027</p>", "<tr><td>Deadline</td><td>January 31, 2027</td></tr>", "Application period: December 1, 2026 – January 31, 2027", "Applications are accepted from December 1 through January 31.", "January 31, 2027 is the last day to apply.", "The deadline is January 31, 2027, and awards are made on April 15, 2027.", "Applications close January 31st of 2027? See January 31."]) yes(t);
  for (const t of ["Awards are announced January 31, 2027", "Deadline: January 30, 2027. Winners announced January 31, 2027", "The deadline is January 15, 2027, and awards are made on January 31, 2027.", "January 15, 2027: application deadline<br>January 31, 2027: winners announced", "Applications open January 31, 2027", "Applications are accepted January 31, 2027 through March 1, 2027", "Deadline: January 31, 2026", "Deadline: January 3, 2027", "Deadline: 11/31/27", "January 31, 2027", "Must be born after January 31, 2027", "Deadline: 1/31/275"]) no(t);
});
test("amounts match to the dollar", () => {
  const f = (t: string, v: string) => findValue(t, "amount", v);
  assert.ok(f(page, "$2,500")); assert.ok(f("Awards of $2500 each", "$2,500 (5 awards)")); assert.ok(f("We give 2,500 USD", "$2,500")); assert.ok(f("From $1,000 up to $10K", "$1,000 to $10,000")); assert.ok(f("a $1.25 million fund", "$1,250,000"));
  assert.ok(!f(page, "$250")); assert.ok(!f(page, "$1,250")); assert.ok(!f("Up to $12,500", "$2,500")); assert.ok(!f("$1,000", "$1,000 to $10,000")); assert.ok(!f("The amount varies", "Varies")); assert.equal(verdict(page, "amount", "$2,000", "$2,500"), "agrees");
  assert.equal(verdict("Full tuition and a monthly stipend", "levels", "12", "11,12"), "unsure");
});
test("reading stays polite: robots.txt at every stop, no wandering off a site, nothing private", async () => {
  const real = globalThis.fetch, seen: string[] = [];
  const site: Record<string, [number, string, Record<string, string>?]> = { "https://a.org/robots.txt": [200, "User-agent: *\nDisallow: /private"], "https://a.org/ok": [200, "<p>hi</p>"], "https://a.org/move": [302, "", { location: "/private/x" }], "https://a.org/out": [302, "", { location: "https://b.org/x" }], "https://b.org/robots.txt": [200, "User-agent: usmsaa-bot\nDisallow: /"], "https://a.org/in": [302, "", { location: "http://127.0.0.1/admin" }] };
  globalThis.fetch = (async (u: string | URL) => { seen.push(String(u)); const [status, body, headers] = site[String(u)] ?? [404, ""]; return new Response(body, { status, headers: { "content-type": "text/html", ...headers } }); }) as typeof fetch;
  try {
    assert.equal(await read("https://a.org/ok"), "<p>hi</p>"); for (const u of ["https://a.org/private/1", "https://a.org/move", "https://a.org/out"]) await assert.rejects(read(u), /robots/); await assert.rejects(read("https://a.org/out", "a.org"), /another site/);
    for (const u of ["https://a.org/in", "http://localhost/x", "http://169.254.169.254/latest", "https://a.org:8080/", "file:///etc/passwd", "http://[::1]/", "http://x.internal/"]) await assert.rejects(read(u), /public web/, u);
    assert.ok(!seen.some((u) => /private|127|b\.org\/x|localhost|169/.test(u)), seen.join(" "));
  } finally { globalThis.fetch = real; }
});
test("story pictures: the story's own, never a logo or a house default", () => {
  const f = (h: string) => findImage(h, "https://news.org/a/b"), m = (v: string, k = "og:image") => `<meta property="${k}" content="${v}">`;
  assert.equal(f(m("https://cdn.org/p/kings-relay.jpg?w=1200&amp;h=630")), "https://cdn.org/p/kings-relay.jpg?w=1200&h=630"); assert.equal(f(`<meta content='/img/run.png' property='og:image'/>`), "https://news.org/img/run.png"); assert.equal(f(m("https://cdn.org/drop.jpg", "twitter:image")), "https://cdn.org/drop.jpg");
  for (const bad of ["http://cdn.org/a.jpg", "https://cdn.org/site-logo.png", "https://cdn.org/default-share.jpg", "https://cdn.org/og_image.png", "https://cdn.org/mark.svg", "data:image/png;base64,xx", "javascript:alert(1)", ""]) assert.equal(f(m(bad)), null, bad);
  assert.equal(f(m("https://cdn.org/a.jpg") + m("120", "og:image:width")), null); assert.equal(f(m("https://cdn.org/logo.png") + m("https://cdn.org/team.jpg") + m("1200", "og:image:width")), "https://cdn.org/team.jpg"); assert.equal(f("<p>none</p>"), null);
});
test("each story gets a drawing that suits it", () => {
  const k = (t: string) => storyKind(news.find((n) => n.title.includes(t))!);
  assert.equal(k("Christmas Drop"), "airdrop"); assert.equal(k("boys wrestling"), "sports"); assert.equal(k("Panthers show"), "sports"); assert.equal(k("art scholar"), "arts"); assert.equal(k("Principal of the Year"), "award"); assert.equal(k("college readiness"), "general");
});

test("preview: a third vote changes the date, it is logged, and a moderator can undo", async () => {
  const a = demoApi("alum"), date = async (x: typeof a) => (await x.scholarships()).find((s) => s.id === "hsf")!, start = await a.fixes();
  assert.equal(start.length, 2); assert.equal((await a.changes()).length, 1); assert.equal(start[0].votes, 2);
  const f = await a.suggest("scholarship", "hsf", "deadline", "2027-02-16"); assert.equal(f.state, "applied"); assert.equal((await date(a)).deadline, "2027-02-16"); assert.equal((await date(a)).checked_at, new Date().toISOString().slice(0, 10));
  const c = (await a.changes())[0]; assert.deepEqual([c.before, c.after, c.by, c.votes], ["2027-02-15", "2027-02-16", "members", 3]); await assert.rejects(a.undoChange(c.id), /Moderators/);
  const one = await a.suggest("scholarship", "fra", "amount", "6000"); assert.deepEqual([one.votes, one.need, one.mine, one.state], [1, 3, true, "open"]); assert.equal((await a.suggest("scholarship", "fra", "amount", "$5,000")).mine, false); assert.ok(!(await a.fixes()).some((x) => x.id === "fra"));
  await assert.rejects(demoApi().suggest("scholarship", "hsf", "deadline", "2027-02-16"), /Sign in/);
  const m = demoApi("moderator"), u = (await m.changes())[0]; await m.undoChange(u.id); assert.equal((await m.scholarships()).find((s) => s.id === u.target)!.deadline, u.before); assert.equal((await m.changes()).length, 2); await assert.rejects(m.undoChange(u.id), /already/);
  await m.suggest("scholarship", "hsf", "url", "https://www.hsf.net/new"); const q = (await m.queue()).find((x) => x.type === "fix")!; assert.equal(q.link, "https://www.hsf.net/scholarship"); await m.decide(q, true); assert.equal((await date(m)).url, "https://www.hsf.net/new");
});

test("preview: results take corrections too", async () => {
  const a = demoApi("alum"), r = (await a.results()).find((x) => x.year < 2015 && x.state === "approved")!, f = await a.suggest("result", r.id, "place", "7"); assert.deepEqual([f.votes, f.state], [1, "open"]); assert.ok((await a.fixes()).some((x) => x.id === r.id && x.mine));
});
// The database ---------------------------------------------------------------------------------------
const db = new PGlite(), sql = (p: string) => readFileSync(new URL("../supabase/" + p, import.meta.url), "utf8");
const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`, MOD = id(90), NEW = id(91), OUT = id(92);
async function as<T = Record<string, unknown>>(uid: string | null, q: string, p: unknown[] = []): Promise<T[]> {
  return db.transaction(async (t) => { await t.query("select set_config('request.uid', $1, true)", [uid ?? ""]); await t.exec(`set local role ${uid ? "authenticated" : "anon"}`); return (await t.query<T>(q, p)).rows; });
}
type J = { fid: string; votes: number; need: number; state: string; mine: boolean; value: string; bot: string | null };
const say = async (n: number | string, field: string, val: string, target = "fisher-house", kind = "scholarship") => (await as<{ j: J }>(typeof n === "string" ? n : id(n), "select suggest_fix($1,$2,$3,$4) j", [kind, target, field, val]))[0].j;
const s = async (f: string, target = "fisher-house") => (await db.query<{ v: string }>(`select (${f})::text v from scholarships where id=$1`, [target])).rows[0].v;
const bot = (fid: string, says: string) => db.query("select record_fix_check($1,$2)", [fid, says]), reset = () => db.exec("delete from fix_changes; delete from fixes;");
before(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;`);
  for (const f of ["0001_init", "0003_overrides_levels", "0007_fixes"]) await db.exec(sql(`migrations/${f}.sql`));
  await db.exec(sql("seed.sql"));
  for (const [n, name] of [...Array.from({ length: 12 }, (_, i) => [id(i + 1), "Member " + "ABCDEFGHIJKL"[i]]), [MOD, "Mod"], [NEW, "Newly Verified"], [OUT, "Not Verified"]]) await db.query("insert into auth.users values ($1,$2)", [n, JSON.stringify({ full_name: name, adult_on: "1990-01-01" })]);
  await db.query("update profiles set verified='verified' where id <> $1", [OUT]); await db.query("insert into moderators values ($1)", [MOD]);
  await db.exec("alter table profiles disable trigger stamp_verified; update profiles set verified_at = now() - interval '60 days', created_at = now() - interval '1 day' * (100 + right(id::text, 2)::int);");
  await db.query("update profiles set verified_at = now() - interval '2 days' where id=$1", [NEW]); await db.exec("alter table profiles enable trigger stamp_verified");
});
test("db: three members change a deadline, and it is logged and dated", async () => {
  assert.deepEqual([(await say(1, "deadline", "2027-02-11")).votes, (await say(2, "deadline", "2027-02-11")).votes, (await say(2, "deadline", "2027-02-11")).votes], [1, 2, 2]); assert.equal(await s("deadline"), "2027-02-10");
  assert.equal((await say(3, "deadline", "2027-02-11")).state, "applied"); assert.equal(await s("deadline"), "2027-02-11"); assert.equal(await s("checked_at = current_date"), "true");
  const log = (await as<{ list_changes: Record<string, unknown> }>(null, "select list_changes()")).map((x) => x.list_changes); assert.equal(log.length, 1); assert.deepEqual([log[0].before, log[0].after, log[0].by, log[0].votes], ["2027-02-10", "2027-02-11", "members", 3]); assert.ok(!JSON.stringify(log).includes(id(3)));
});
test("db: who may vote, and whose vote counts", async () => {
  await reset(); await assert.rejects(say(OUT, "amount", "$1"), /Verify/); await assert.rejects(as(null, "select suggest_fix('scholarship','fisher-house','amount','$1')"), /permission denied/);
  for (const n of [1, 2]) await say(n, "amount", "$9,000"); const f = await say(NEW, "amount", "$9,000"); assert.deepEqual([f.votes, f.state, f.mine], [2, "open", true]);
  await as(NEW, "update profiles set verified_at='2020-01-01', created_at='2020-01-01' where id=auth.uid()"); await db.exec("select settle_fixes()"); assert.notEqual(await s("amount"), "$9,000");
  await db.exec("update fix_votes set at = now() - interval '31 days'"); assert.equal((await say(3, "amount", "$9,000")).votes, 1);
  await say(1, "amount", "$8,000"); assert.equal((await as<{ list_fixes: J }>(id(5), "select list_fixes()")).filter((x) => x.list_fixes.votes > 0).length, 2); // one vote each
  assert.equal((await as(null, "select list_fixes()")).length, 0); // free text stays with members until it is applied
  assert.equal((await say(1, "amount", (await s("amount"))!)).state, "rejected"); await assert.rejects(say(1, "amount", (await s("amount"))!), /what it says now/); // taken back
});
test("db: accounts made together, or vouched for by the same person, are one, and go to a moderator", async () => {
  await reset(); await db.exec("alter table profiles disable trigger stamp_verified"); const joined = (await db.query("select id, created_at from profiles")).rows as { id: string; created_at: string }[];
  await db.query("update profiles set created_at = '2026-01-01' where id = any($1)", [[id(1), id(2), id(3)]]); for (const n of [1, 2]) assert.equal((await say(n, "amount", "$7,000")).votes, 1); const t = await say(3, "amount", "$7,000"); assert.deepEqual([t.votes, t.state], [1, "review"]);
  for (const j of joined) await db.query("update profiles set created_at=$2 where id=$1", [j.id, j.created_at]); await db.exec("alter table profiles enable trigger stamp_verified"); await reset();
  await db.exec("create table vouches (requester uuid, voucher uuid, state text)"); for (const n of [1, 2]) await db.query("insert into vouches values ($1,$2,'yes')", [id(n), id(9)]);
  await say(1, "amount", "$7,000"); await say(2, "amount", "$7,000"); assert.equal((await say(3, "amount", "$7,000")).votes, 2); assert.equal((await say(4, "amount", "$7,000")).state, "applied"); await db.exec("drop table vouches");
});
test("db: the bot makes two enough, or sends it to a moderator", async () => {
  await reset(); const f = await say(1, "deadline", "2027-02-12"); await say(2, "deadline", "2027-02-12"); await bot(f.fid, "agrees"); assert.equal(await s("deadline"), "2027-02-12"); assert.equal((await db.query<{ by: string }>("select by from fix_changes")).rows[0].by, "bot");
  const g = await say(1, "deadline", "2027-02-20"); await bot(g.fid, "disagrees"); for (const n of [2, 3, 4]) await say(n, "deadline", "2027-02-20"); assert.equal(await s("deadline"), "2027-02-12");
  assert.equal((await as(id(1), "select fix_queue()")).length, 0); assert.equal((await as(MOD, "select fix_queue()")).length, 1); await assert.rejects(as(id(1), "select decide_fix($1,true)", [g.fid]), /moderators only/);
  await as(MOD, "select decide_fix($1,false)", [g.fid]); assert.equal(await s("deadline"), "2027-02-12"); for (const n of [5, 6, 7]) await say(n, "deadline", "2027-02-20"); assert.equal(await s("deadline"), "2027-02-12"); // turned down lately, so it waits again
  await as(MOD, "select decide_fix((select fid from (select (fix_queue()->>'fid')::uuid fid) q), true)"); assert.equal(await s("deadline"), "2027-02-20");
});
test("db: a link never changes by itself, and other fields refuse links", async () => {
  await reset(); for (const n of [1, 2, 3, 4]) assert.equal((await say(n, "url", "https://evil.example.com/apply")).state, "review"); assert.match(await s("url"), /fisherhouse/);
  await assert.rejects(say(1, "who", "Apply at evil.com"), /links/); for (const [f, v] of [["deadline", "2027-02-30"], ["deadline", "2035-01-01"], ["levels", "13"], ["overseas", "x"], ["bot_note", "x"], ["url", "javascript:x"]]) await assert.rejects(say(1, f, v), /./, f);
});
test("db: undo is for moderators, is logged, and a flip-flop locks the field", async () => {
  await reset(); const was = await s("levels"); for (const n of [1, 2, 3]) await say(n, "levels", "college,11,12"); assert.equal(await s("levels"), "{11,12,college}"); const c = (await db.query<{ id: string }>("select id from fix_changes")).rows[0].id;
  await assert.rejects(as(id(1), "select undo_change($1)", [c]), /moderators only/); await as(MOD, "select undo_change($1)", [c]); assert.equal(await s("levels"), was); await assert.rejects(as(MOD, "select undo_change($1)", [c]), /already undone/); assert.equal((await db.query("select 1 from fix_changes")).rows.length, 2);
  for (const n of [4, 5, 6]) assert.equal((await say(n, "levels", "11,12,college")).state, "review"); assert.equal(await s("levels"), was);
});
test("db: ten a day, and the tables are out of reach", async () => {
  await reset(); const ids = (await db.query<{ id: string }>("select id from scholarships where id <> 'fisher-house' limit 11")).rows.map((r) => r.id); for (const t of ids.slice(0, 10)) await say(8, "amount", "$123", t); await assert.rejects(say(8, "amount", "$123", ids[10]), /ten/i);
  for (const q of ["select * from fixes", "select * from fix_votes", "select * from fix_changes", "insert into fix_votes values (gen_random_uuid(), auth.uid())", "select record_fix_check(gen_random_uuid(),'agrees')", "select settle_fixes()", "select fix_write('scholarship','fisher-house','url','https://x.y')"]) await assert.rejects(as(id(1), q), /permission denied/, q);
});
test("db: results work once the archive table exists", async () => {
  await reset(); await assert.rejects(say(1, "mark", "4:31.0", "r1", "result"), /Not found/);
  await db.exec("create table results (id text primary key, series text, activity text, year int, kind text, division text, event text, place int, school text, school_text text, name text, mark text, note text, src text, state text default 'approved', claimed_by uuid); insert into results (id, activity, year, kind, event, school, name, mark) values ('r1','track',2004,'individual','Boys mile','ej-king-middle-high','Jon Smyth','4:32.1'), ('r2','track',extract(year from now())::int,'individual','Boys mile','ej-king-middle-high','Young Person','4:40')");
  const r = async (f: string) => (await db.query<{ v: string }>(`select ${f}::text v from results where id='r1'`)).rows[0].v;
  for (const n of [1, 2, 3]) await say(n, "mark", "4:31.1", "r1", "result"); assert.equal(await r("mark"), "4:31.1"); for (const n of [1, 2, 3]) await say(n, "place", "2", "r1", "result"); assert.equal(await r("place"), "2");
  for (const n of [1, 2, 3]) await say(n, "name", "John Smyth", "r1", "result"); assert.equal(await r("name"), "John Smyth"); for (const n of [1, 2, 3]) assert.equal((await say(n, "name", "Ana Reyes", "r1", "result")).state, "review"); assert.equal(await r("name"), "John Smyth"); for (const n of [1, 2, 3]) assert.equal((await say(n, "year", "1999", "r1", "result")).state, "review");
  // A minor's name can't be fished out through a suggestion.
  for (const n of [4, 5, 6]) assert.equal((await say(n, "name", "Young Persons", "r2", "result")).state, "review"); assert.ok(!JSON.stringify(await as(id(4), "select list_fixes() union all select list_changes()")).includes("Young"));
  await db.exec("drop table results");
});
test("db: with the real archive, claimed, hidden and taken-off names stay with moderators", async () => {
  await reset(); await db.exec(sql("migrations/0004_archive.sql"));
  const add = (i: string, year: number, name: string, off = false) => db.query("insert into results (id, activity, year, kind, event, school, name, mark, src, state, name_off) values ($1,'track',$2,'individual','Boys mile','ej-king-middle-high',$3,'4:40','test','approved',$4)", [i, year, name, off]);
  await add("old", 2004, "Jon Smyth"); await add("claimed", 2005, "Ann Holder"); await add("off", 2006, "Pat Private", true); await add("new", new Date().getFullYear(), "Young Person"); await db.query("insert into result_claims (result_id, profile_id, solo, state) values ('claimed',$1,true,'approved')", [id(9)]);
  const all = async (t: string, f: string, v: string) => { let last = ""; for (const n of [1, 2, 3]) last = (await say(n, f, v, t, "result")).state; return last; };
  assert.equal(await all("old", "mark", "4:39"), "applied"); assert.equal(await all("old", "place", "2"), "applied"); assert.equal(await all("old", "name", "John Smyth"), "applied"); assert.equal(await all("new", "mark", "4:41"), "applied");
  for (const [t, v] of [["claimed", "Anne Holder"], ["off", "Patrick Private"], ["new", "Young Persons"]]) assert.equal(await all(t, "name", v), "review", t); assert.equal(await all("new", "year", "2001"), "review");
  assert.ok(!/Private|Young/.test(JSON.stringify(await as(id(4), "select list_fixes() union all select list_changes()"))));
});
