// School email check: send a 6-digit code to a dodea.edu address, then confirm it.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, configured, userDb } from "@/lib/server/db";
import { isSchoolEmail, org } from "@/lib/config";
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const hash = (s: string) => createHmac("sha256", process.env.CODE_SECRET!).update(s).digest("hex");
export async function POST(req: Request) {
  if (!configured || !process.env.CODE_SECRET) return bad("Verification isn't set up yet.", 503);
  const { data: { user } } = await (await userDb()).auth.getUser();
  if (!user) return bad("Sign in first.", 401);
  const body = (await req.json().catch(() => ({}))) as { email?: unknown; code?: unknown }, db = adminDb();
  const { data: row } = await db.from("email_codes").select("*").eq("profile_id", user.id).maybeSingle();

  if (typeof body.email === "string") {
    const email = body.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || !isSchoolEmail(email)) return bad("Use an address ending in dodea.edu or student.dodea.edu.");
    if (row && +new Date(row.expires_at) - 14 * 6e4 > Date.now()) return bad("Wait a minute before asking for another code.", 429);
    const { data: used } = await db.from("used_school_emails").select("profile_id").eq("email_hash", hash(email)).maybeSingle();
    if (used && used.profile_id !== user.id) return bad("That address has already verified another account.");
    const code = String(randomInt(1e5, 1e6));
    const { error } = await db.from("email_codes").upsert({ profile_id: user.id, email, code_hash: hash(user.id + code), tries: 0, expires_at: new Date(Date.now() + 15 * 6e4).toISOString() });
    if (error) return bad("Couldn't create a code. Try again.", 500);
    const sent = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: email, subject: `Your ${org.short} code`, text: `Your code is ${code}. It works for 15 minutes.\n\nIf you didn't ask for this, ignore it. ${org.long} is independent and not part of DoDEA.` }) });
    return sent.ok ? NextResponse.json({ ok: true }) : bad("The email couldn't be sent. Your school may block outside mail, so try a transcript instead.", 502);
  }
  if (typeof body.code === "string") {
    if (!row || new Date(row.expires_at) < new Date()) return bad("That code has expired. Ask for a new one.");
    if (row.tries >= 5) return bad("Too many tries. Ask for a new code.", 429);
    await db.from("email_codes").update({ tries: row.tries + 1 }).eq("profile_id", user.id);
    if (!timingSafeEqual(Buffer.from(hash(user.id + body.code.trim())), Buffer.from(row.code_hash))) return bad("That code doesn't match.");
    const { error: taken } = await db.from("used_school_emails").upsert({ email_hash: hash(row.email), profile_id: user.id });
    const { error } = taken ? { error: taken } : await db.from("profiles").update({ verified: "verified", verified_by: "dodea_email" }).eq("id", user.id);
    if (error) return bad("Couldn't save that. Try again.", 500);
    await db.from("email_codes").delete().eq("profile_id", user.id);
    return NextResponse.json({ ok: true });
  }
  return bad("Send an email or a code.");
}
