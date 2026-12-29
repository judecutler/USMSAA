// School email check: send a 6-digit code to a dodea.edu address, then confirm it.
import { createHmac, randomInt } from "node:crypto";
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
    const email = body.email.trim().toLowerCase().replace(/\+[^@]*(?=@)/, "");
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || !isSchoolEmail(email)) return bad("Use an address ending in dodea.edu or student.dodea.edu.");
    if (row && +new Date(row.expires_at) - 14 * 6e4 > Date.now()) return bad("Wait a minute before asking for another code.", 429);
    // Five codes a day, so guessing never gets far.
    const today = new Date().toISOString().slice(0, 10), asked = row?.asked_on === today ? row.asked + 1 : 1;
    if (asked > 5) return bad("That’s five codes today. Try again tomorrow, or use another way to verify.", 429);
    const { data: used } = await db.from("used_school_emails").select("profile_id").eq("email_hash", hash(email)).maybeSingle();
    if (used && used.profile_id !== user.id) return bad("That address has already verified another account.");
    const code = String(randomInt(1e5, 1e6));
    const { error } = await db.from("email_codes").upsert({ profile_id: user.id, email, code_hash: hash(user.id + code), tries: 0, asked, asked_on: today, expires_at: new Date(Date.now() + 15 * 6e4).toISOString() });
    if (error) return bad("Couldn't create a code. Try again.", 500);
    const sent = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: email, subject: `Your ${org.short} code`, text: `Your code is ${code}. It works for 15 minutes.\n\nIf you didn't ask for this, ignore it. ${org.long} is independent and not part of DoDEA.` }) });
    return sent.ok ? NextResponse.json({ ok: true }) : bad("The email couldn't be sent. Your school may block outside mail, so try a transcript instead.", 502);
  }
  if (typeof body.code === "string") {
    if (!row) return bad("That code has expired. Ask for a new one.");
    const { data: no, error } = await db.rpc("finish_school_code", { uid: user.id, mail: row.email, mail_hash: hash(row.email), hash: hash(user.id + body.code.trim()) });
    if (error) return bad("Couldn't save that. Try again.", 500); if (no) return bad(no as string);
    return NextResponse.json({ ok: true });
  }
  return bad("Send an email or a code.");
}
