// Right after a member suggests a correction, read the program's own page and see what it says.
import { NextResponse } from "next/server";
import { adminDb, configured, userDb } from "@/lib/server/db";
import { pageText, read, verdict } from "@/lib/server/bots";
import { valueOf } from "@/lib/corrections";
import type { Scholarship } from "@/lib/types";
export const maxDuration = 60;
const say = (body: object, status = 200) => NextResponse.json(body, { status });
export async function POST(req: Request) {
  if (!configured) return say({ error: "Not set up yet." }, 503);
  const { data: { user } } = await (await userDb()).auth.getUser();
  if (!user) return say({ error: "Sign in first." }, 401);
  const { id } = (await req.json().catch(() => ({}))) as { id?: unknown };
  if (typeof id !== "string" || !/^[\da-f-]{36}$/i.test(id)) return say({ error: "Which suggestion?" }, 400);
  // Only for a suggestion this person made or backed, only scholarships, and each at most every six hours.
  const db = adminDb(), { data: vote } = await db.from("fix_votes").select("source").eq("fix_id", id).eq("voter", user.id).eq("withdrawn", false).maybeSingle();
  if (!vote) return say({ error: "Not found." }, 404);
  const { data: f } = await db.from("fixes").select("*").eq("id", id).eq("kind", "scholarship").neq("field", "url").in("state", ["open", "review"]).maybeSingle();
  if (!f || (f.bot_at && Date.now() - +new Date(f.bot_at) < 216e5)) return say({ ok: true });
  const { data: s } = await db.from("scholarships").select("*").eq("id", f.target).maybeSingle<Scholarship>();
  if (!s) return say({ error: "Not found." }, 404);
  await db.from("fixes").update({ bot_at: new Date().toISOString() }).eq("id", id); // claimed before the slow part, so a double tap reads the page once
  let says: string = "unsure";
  try {
    const own = new URL(s.url), judge = (html: string) => verdict(pageText(html), f.field, valueOf(s, f.field), f.value);
    says = judge(await read(s.url));
    // A member's link is opened only when it is on the program's own site.
    if (says === "unsure" && vote.source && new URL(vote.source).hostname === own.hostname) says = judge(await read(vote.source, own.hostname));
  } catch { /* unreadable page: the bot has no opinion */ }
  const { error } = await db.rpc("record_fix_check", { fid: id, says });
  return error ? say({ error: "Couldn’t save the check." }, 500) : say({ ok: true });
}
