import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { schools } from "../src/data/schools"; import data from "../src/data/yearbooks.json"; import { bookFor, booksOf, historyUrl, loadBooks } from "../src/lib/yearbooks"; import { find, index } from "../src/lib/search";
await loadBooks();
test("yearbooks: every school of ours has a shelf that is really on the AOSHS list", () => {
  const ids = new Set(readFileSync(new URL("../aoshs/data/schools.txt", import.meta.url), "utf8").split("\n").map((l) => +l.split("|")[0]).filter(Boolean)); assert.equal(ids.size, 823);
  for (const s of schools) { const l = (data as unknown as Record<string, { id: number; path: string }[]>)[s.id]; assert.ok(l?.length, s.id); for (const x of l) assert.ok(ids.has(x.id) && /^[a-z]{2}\/[a-z]{2}$/.test(x.path), s.id); }
});
test("yearbooks: a year opens that year's scan, and recent years stay closed", () => {
  const king = booksOf("ej-king-middle-high"); assert.ok(king.length > 45); assert.match(bookFor("ej-king-middle-high", 1995)!.url, /^https:.*sasebo.*1995.*\.pdf$/); assert.equal(bookFor("ej-king-middle-high", 1999), null); assert.match(historyUrl("ej-king-middle-high")!, /school-histories/);
  for (const s of schools) for (const b of booksOf(s.id)) assert.ok(b.year >= 1900 && b.year <= new Date().getFullYear() - 4 && b.url.endsWith(".pdf"), s.id + b.year);
});
test("search: yearbooks appear once a year is typed", () => {
  const rows = index({ members: [], posts: [], news: [], scholarships: [] }); assert.equal(find(rows, "E.J. King").some((r) => r.group === "Yearbooks"), false); const hit = find(rows, "sasebo 1995").find((r) => r.group === "Yearbooks"); assert.match(hit!.href, /1995/);
});
