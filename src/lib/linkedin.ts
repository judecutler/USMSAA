// Reads the archive LinkedIn gives any member under Settings > Data privacy > Get a copy of your data.
// It runs in the browser: the file is never uploaded, only the fields the member keeps are saved.
import { unzipSync, strFromU8 } from "fflate";
import type { Job, School } from "./types";

export function csv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]]; let cell = "", q = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
    else cell += c;
  }
  if (cell || rows.at(-1)!.length) rows.at(-1)!.push(cell.replace(/\r$/, ""));
  const [head, ...body] = rows.filter((r) => r.length > 1 || r[0]);
  return (body ?? []).map((r) => Object.fromEntries((head ?? []).map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}
export type Imported = { full_name?: string; headline?: string; bio?: string; career?: Job[]; education?: School[] };

export function fromCsv(files: Record<string, string>): Imported {
  const get = (n: string) => { const k = Object.keys(files).find((f) => f.toLowerCase().endsWith(n)); return k ? csv(files[k]) : []; };
  const out: Imported = {}, p = get("profile.csv")[0], jobs = get("positions.csv"), eds = get("education.csv");
  if (p) {
    out.full_name = [p["First Name"], p["Last Name"]].filter(Boolean).join(" ") || undefined;
    out.headline = p["Headline"]?.slice(0, 140) || undefined; out.bio = p["Summary"]?.slice(0, 1200) || undefined;
  }
  if (jobs.length) out.career = jobs.map((j) => ({ title: j["Title"], org: j["Company Name"], from: j["Started On"], to: j["Finished On"] || "Now" })).filter((j) => j.title || j.org).slice(0, 12);
  if (eds.length) out.education = eds.map((e) => ({ school: e["School Name"], degree: e["Degree Name"], year: (e["End Date"] || "").match(/\d{4}/)?.[0] })).filter((e) => e.school).slice(0, 8);
  if (!Object.values(out).some(Boolean)) throw new Error("No LinkedIn data found. Choose the .zip LinkedIn emailed you, or Profile.csv, Positions.csv and Education.csv from inside it.");
  return out;
}
export async function readExport(list: File[]): Promise<Imported> {
  const files: Record<string, string> = {};
  for (const f of list) {
    if (f.size > 60e6) throw new Error("That file is too large to be a LinkedIn export.");
    if (/\.zip$/i.test(f.name)) {
      const z = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (e) => /(^|\/)(profile|positions|education)\.csv$/i.test(e.name) && e.originalSize < 5e6 });
      for (const [n, b] of Object.entries(z)) files[n] = strFromU8(b);
    } else files[f.name] = await f.text();
  }
  return fromCsv(files);
}
