import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { checkForm, bookmarklet } from "../src/lib/formcheck";
import { csv, readExport } from "../src/lib/linkedin";
import { adultOn, isSchoolEmail } from "../src/lib/config";
import { findStories, newsSources, robotsAllow } from "../src/lib/server/bots";
import { demoApi } from "../src/lib/demo";
import { bases } from "../src/data/bases";
import { find, index } from "../src/lib/search";
import { scholarships } from "../src/data/scholarships";
import { news } from "../src/data/news";
import { life, statusIn } from "../src/data/bases";
import { histories, newsAbout, victories, famous } from "../src/data/history";
import { samplePosts, members } from "../src/data/sample";
const names = "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming".split(",");
const sel = (l: string[]) => `<form><select name=c><option>US</select><select>${l.map((x) => `<option value="x">${x}</option>`).join("")}</select></form>`;
test("form check: missing, partial, complete, unclosed options, plain text", () => {
  assert.deepEqual(checkForm(sel(names)).missing, ["AA", "AE", "AP"]); assert.deepEqual(checkForm(sel([...names, "Armed Forces Pacific"])).missing, ["AA", "AE"]);
  assert.equal(checkForm(sel([...names, "AA", "AE", "AP"])).verdict, "ok"); assert.equal(checkForm(`<select>${names.map((n) => "<option>" + n).join("")}</select>`).verdict, "blocked"); assert.equal(checkForm(names.join("\n")).verdict, "blocked");
  assert.equal(checkForm("<p>Apply now</p>").verdict, "nothing");
});
test("form check: wording that excludes, and wording that doesn't", () => {
  assert.equal(checkForm("Open to legal residents of the 50 United States and D.C. only.").verdict, "wording"); assert.equal(checkForm("Open to residents of the fifty (50) states.").verdict, "wording");
  assert.equal(checkForm("Open to residents of the 50 states or dependents on overseas military bases.").verdict, "nothing"); assert.equal(checkForm("We have given awards in 50 cities.").verdict, "nothing");
});
test("bookmark is valid JavaScript", () => { new Function(decodeURIComponent(bookmarklet("https://x.org").slice(11))); });
test("LinkedIn export: quotes, newlines, zip", async () => {
  assert.deepEqual(csv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n'), [{ a: 'x, "y"', b: "1\n2" }]);
  const z = zipSync({ "Profile.csv": strToU8("First Name,Last Name,Headline\nA,B,Pilot"), "Positions.csv": strToU8("Company Name,Title,Started On,Finished On\nDelta,FO,Jan 2020,"), "Connections.csv": strToU8("private") });
  const r = await readExport([new File([z as BlobPart], "export.zip")]); assert.equal(r.full_name, "A B"); assert.deepEqual(r.career, [{ title: "FO", org: "Delta", from: "Jan 2020", to: "Now" }]);
  await assert.rejects(readExport([new File(["x"], "a.csv")]), /No LinkedIn data/);
});
test("ages round toward younger; school email must match exactly", () => {
  const t = new Date("2026-12-28"); assert.equal(adultOn("2008-12", t), "2027-01-01"); assert.throws(() => adultOn("2013-12", t), /13/); assert.equal(adultOn("2013-11", t), "2031-12-01");
  assert.ok(isSchoolEmail("A@Student.DoDEA.edu")); for (const e of ["a@fakedodea.edu", "a@dodea.edu.evil.com", "a@x.dodea.edu", "a"]) assert.ok(!isSchoolEmail(e));
});
test("robots.txt rules", () => {
  assert.ok(!robotsAllow("User-agent: *\nDisallow: /news", "/news/a")); assert.ok(robotsAllow("User-agent: *\nDisallow: /\nAllow: /news", "/news/a")); assert.ok(robotsAllow("User-agent: *\nDisallow:", "/a")); assert.ok(robotsAllow("User-agent: badbot\nDisallow: /", "/a")); assert.ok(!robotsAllow("User-agent: *\nDisallow: /*.html$", "/a.html"));
});
test("news reader keeps story links and dates, drops the rest", () => {
  const d = findStories('<a href="/news/articles/big-story-here">A long enough headline &amp; more</a><time datetime="2026-12-10T00:00">x</time><a href="/about">About the agency today</a>', newsSources[0]); assert.deepEqual(d, [{ url: "https://www.dodea.edu/news/articles/big-story-here", title: "A long enough headline & more", source: "DoDEA", published: "2026-12-10" }]);
  const s = findStories('<a href="/sports/pacific/2026-10-20/far-east-xc-1.html">Panthers show talent and depth</a><a href="/sports/pacific/2026-10-20/nfl-2.html">Something about football players</a>', newsSources[1]); assert.equal(s.length, 1); assert.equal(s[0].published, "2026-10-20");
});
test("demo mode follows the same privacy rules", async () => {
  const out = await demoApi().members(); assert.ok(out.length && out.every((m) => m.visibility === "public" && m.stops === null && m.area === null)); assert.ok((await demoApi("alum").members()).some((m) => m.visibility === "private" && m.stops));
  const kid = demoApi("student"); await assert.rejects(kid.request("nate-brannigan", "connect", "hi"), /under 18/); await kid.request("jordan-ellis", "mentor", "hi"); await kid.save({ visibility: "public" }); assert.equal((await kid.me())!.visibility, "private"); assert.equal((await demoApi().posts()).filter((p) => p.kind !== "history").length, 0);
});
test("every base mentioned in the content exists, and open school counts match", () => {
  const ids = new Set(bases.map((b) => b.id)); assert.equal(ids.size, bases.length); for (const x of [...histories, ...victories, ...samplePosts, ...famous]) assert.ok(ids.has(x.base), x.base); for (const m of members) for (const s of m.stops!) assert.ok(ids.has(s.base), s.base);
  const n = (r: string) => bases.filter((b) => b.region === r && !b.closed).flatMap((b) => b.schools).length; assert.deepEqual([n("americas"), n("europe")], [50, 64]); console.log("pacific", n("pacific"));
});

test("one search finds people, schools, scholarships, histories and news, ignoring accents", async () => {
  const ix = async (p: "visitor" | "alum") => { const a = demoApi(p); return index({ members: await a.members(), posts: await a.posts(), news, scholarships }); }, out = await ix("visitor"), alum = await ix("alum"), g = (r: typeof out, q: string) => find(r, q).map((h) => h.group + ":" + h.title);
  assert.equal(g(out, "tomas")[0], "Members:Tomás Herrera"); assert.ok(g(out, "nurnberg").includes("Schools:Nürnberg")); assert.ok(g(out, "kinnick 2009").includes("Members:Danielle Okafor")); assert.ok(g(out, "GE-Reagan")[0].startsWith("Scholarships")); assert.ok(g(out, "christmas drop")[0].startsWith("News")); assert.ok(g(out, "typhoon")[0].startsWith("Histories"));
  assert.ok(!g(out, "whitfield").length && g(alum, "whitfield").length); assert.ok(!g(out, "reunion").length && g(alum, "reunion").length);
});
test("news is matched to the schools it names", () => {
  const at = (id: string) => newsAbout(news, bases.find((b) => b.id === id)!).map((n) => n.title); assert.ok(at("ramstein").some((t) => t.includes("Ramstein Elementary"))); assert.ok(at("sasebo").some((t) => t.includes("art scholar"))); assert.equal(at("munich").length, 0); assert.equal(at("rota").length, 0);
});
test("school dates make sense, and every scholarship says who can apply", () => {
  for (const [k, l] of Object.entries(life)) { const b = bases.find((x) => x.id === k)!; assert.ok(b, k); assert.equal(!!l.to, b.closed, k); assert.ok(!l.to || l.to > l.from); }
  const h = bases.find((b) => b.id === "heidelberg")!; assert.deepEqual([1945, 1980, 2013, 2026].map((y) => statusIn(h, y)), ["before", "open", "closed", "closed"]); for (const s of scholarships) assert.ok(s.levels.length, s.id);
});
