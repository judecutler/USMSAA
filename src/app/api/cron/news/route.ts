import { NextResponse } from "next/server";
import { adminDb, configured, cronAllowed } from "@/lib/server/db";
import { findImage, findStories, newsSources, read } from "@/lib/server/bots";
export const maxDuration = 300;
export async function GET(req: Request) {
  if (!configured || !cronAllowed(req)) return new NextResponse("Not allowed", { status: 401 });
  const log: Record<string, string> = {}, db = adminDb(), start = Date.now();
  for (const s of newsSources) {
    try { const found = findStories(await read(s.page), s); if (found.length) { const { error } = await db.from("news").upsert(found, { onConflict: "url", ignoreDuplicates: true }); if (error) throw new Error(error.message); } log[s.page] = found.length + " stories"; }
    catch (e) { log[s.page] = "failed: " + (e as Error).message; }
  }
  // Each story's own page is opened once, for the address of its picture. The picture itself stays on the publisher's site.
  const { data } = await db.from("news").select("url").is("image_at", null).order("published", { ascending: false }).limit(20);
  for (const { url } of data ?? []) {
    if (Date.now() - start > 24e4) break;
    let image: string | null = null;
    try { image = findImage(await read(url), url); log[url] = image ? "picture" : "no picture"; } catch (e) { log[url] = "failed: " + (e as Error).message; }
    await db.from("news").update({ image, image_at: new Date().toISOString() }).eq("url", url);
    await new Promise((r) => setTimeout(r, 1500));
  }
  return NextResponse.json(log);
}
