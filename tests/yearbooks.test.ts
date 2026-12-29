import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { schools } from "../src/data/schools"; import data from "../src/data/yearbooks.json"; import { yearsIn } from "../src/components/Yearbooks";
test("yearbooks: every school of ours has a shelf that is really on the AOSHS list", () => {
  const ids = new Set(readFileSync(new URL("../aoshs/data/schools.txt", import.meta.url), "utf8").split("\n").map((l) => +l.split("|")[0]).filter(Boolean)); assert.equal(ids.size, 817);
  for (const s of schools) { const l = (data as Record<string, { id: number; path: string }[]>)[s.id]; assert.ok(l?.length, s.id); for (const x of l) assert.ok(ids.has(x.id) && /^[a-z]{2}\/[a-z]{2}$/.test(x.path), s.id); }
  assert.deepEqual(yearsIn("1954,1960-1962"), [1954, 1960, 1961, 1962]);
});
