// Rechecks every listed scholarship page for state lists without AA, AE and AP, and for "50 states" wording.
// It files a report for a person to confirm. It never changes a scholarship's rating by itself.
// The same visit checks members' open corrections against the page. Whether anything changes is the database's decision.
import { NextResponse } from "next/server";
import { adminDb, configured, cronAllowed } from "@/lib/server/db";
import { describe, pageText, read, verdict } from "@/lib/server/bots";
import { valueOf } from "@/lib/corrections";
import type { Scholarship } from "@/lib/types";
export const maxDuration = 300;
export async function GET(req: Request) {
  if (!configured || !cronAllowed(req)) return new NextResponse("Not allowed", { status: 401 });
  const db = adminDb(), log: Record<string, string> = {}, start = Date.now(), cols = "id,name,url,deadline,amount,who,levels,overseas";
  const { data: open } = await db.from("fixes").select("id,target,field,value").eq("kind", "scholarship").in("state", ["open", "review"]);
  const wanted = [...new Set((open ?? []).map((f) => f.target as string))].slice(0, 15);
  const [first, rest] = await Promise.all([wanted.length ? db.from("scholarships").select(cols).in("id", wanted) : { data: [] }, db.from("scholarships").select(cols).order("bot_at", { nullsFirst: true }).limit(25)]);
  const list = [...new Map([...(first.data ?? []), ...(rest.data ?? [])].map((s) => [s.id, s as unknown as Scholarship])).values()].slice(0, 25);
  for (const s of list) {
    if (Date.now() - start > 25e4) break;
    let note: string | null = null;
    try {
      const html = await read(s.url), r = describe(html), text = pageText(html); note = r.note; log[s.id] = r.verdict;
      if (r.verdict === "blocked" || r.verdict === "wording") {
        const { count } = await db.from("scholarship_reports").select("id", { count: "exact", head: true }).eq("url", s.url).neq("state", "fixed");
        if (!count) await db.from("scholarship_reports").insert({ name: s.name, url: s.url, problem: r.verdict === "blocked" ? "no_apo" : "states_only", detail: note, found_by: "bot", reporter: null });
      }
      for (const f of (open ?? []).filter((f) => f.target === s.id && f.field !== "url")) await db.rpc("record_fix_check", { fid: f.id, says: verdict(text, f.field, valueOf(s, f.field), f.value) });
    } catch (e) { log[s.id] = "failed: " + (e as Error).message; }
    await db.from("scholarships").update({ bot_note: note, bot_at: new Date().toISOString() }).eq("id", s.id);
    await new Promise((r) => setTimeout(r, 1500));
  }
  await db.rpc("settle_fixes"); // votes start to count a week after someone is verified, and stop after 30 days
  return NextResponse.json(log);
}
