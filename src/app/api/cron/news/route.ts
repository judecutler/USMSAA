import { NextResponse } from "next/server";
import { adminDb, configured, cronAllowed } from "@/lib/server/db";
import { findStories, newsSources, read } from "@/lib/server/bots";
export const maxDuration = 120;
export async function GET(req: Request) {
  if (!configured || !cronAllowed(req)) return new NextResponse("Not allowed", { status: 401 });
  const log: Record<string, string> = {}, db = adminDb();
  for (const s of newsSources) {
    try { const found = findStories(await read(s.page), s); if (found.length) { const { error } = await db.from("news").upsert(found, { onConflict: "url", ignoreDuplicates: true }); if (error) throw new Error(error.message); } log[s.page] = found.length + " stories"; }
    catch (e) { log[s.page] = "failed: " + (e as Error).message; }
  }
  return NextResponse.json(log);
}
