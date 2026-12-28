// Rechecks every listed scholarship page for state lists without AA, AE and AP, and for "50 states" wording.
// It files a report for a person to confirm. It never changes a scholarship's rating by itself.
import { NextResponse } from "next/server";
import { adminDb, configured, cronAllowed } from "@/lib/server/db";
import { describe, read } from "@/lib/server/bots";
export const maxDuration = 300;
export async function GET(req: Request) {
  if (!configured || !cronAllowed(req)) return new NextResponse("Not allowed", { status: 401 });
  const db = adminDb(), { data } = await db.from("scholarships").select("id,name,url").order("bot_at", { nullsFirst: true }).limit(25), log: Record<string, string> = {};
  for (const s of data ?? []) {
    let note: string | null = null;
    try {
      const r = describe(await read(s.url)); note = r.note; log[s.id] = r.verdict;
      if (r.verdict === "blocked" || r.verdict === "wording") {
        const { count } = await db.from("scholarship_reports").select("id", { count: "exact", head: true }).eq("url", s.url).neq("state", "fixed");
        if (!count) await db.from("scholarship_reports").insert({ name: s.name, url: s.url, problem: r.verdict === "blocked" ? "no_apo" : "states_only", detail: note, found_by: "bot", reporter: null });
      }
    } catch (e) { log[s.id] = "failed: " + (e as Error).message; }
    await db.from("scholarships").update({ bot_note: note, bot_at: new Date().toISOString() }).eq("id", s.id);
    await new Promise((r) => setTimeout(r, 1500));
  }
  return NextResponse.json(log);
}
