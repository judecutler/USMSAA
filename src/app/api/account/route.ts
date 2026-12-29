// Deletes the signed-in person's account. The profile, messages, claims and vouches go with it. Archive results they sent in stay, without their name on the submission.
import { NextResponse } from "next/server";
import { adminDb, configured, userDb } from "@/lib/server/db";
const say = (body: object, status = 200) => NextResponse.json(body, { status });
export async function POST(req: Request) {
  if (!configured) return say({ error: "Not set up yet." }, 503);
  const { data: { user } } = await (await userDb()).auth.getUser(); if (!user) return say({ error: "Sign in first." }, 401);
  if (((await req.json().catch(() => ({}))) as { sure?: unknown }).sure !== "delete") return say({ error: "Type delete to confirm." }, 400);
  const db = adminDb(), { data: mod } = await db.from("moderators").select("id").eq("id", user.id).maybeSingle();
  if (mod) return say({ error: "Moderators need to step down first, so there is always someone to review." }, 400);
  // Files first: nothing else would point at them afterwards.
  for (const bucket of ["verification"]) { const { data: files, error } = await db.storage.from(bucket).list(user.id, { limit: 1000 }); if (error) return say({ error: "Couldn’t delete that. Try again." }, 500); if (files.length) { const { error: e } = await db.storage.from(bucket).remove(files.map((f) => `${user.id}/${f.name}`)); if (e) return say({ error: "Couldn’t delete that. Try again." }, 500); } }
  const { error } = await db.auth.admin.deleteUser(user.id);
  return error ? say({ error: "Couldn’t delete that. Try again." }, 500) : say({ ok: true });
}
