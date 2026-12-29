// Three small jobs for a signed-in member: send what they just wrote, text them a code, check the code.
// And one for mail apps: the one-click unsubscribe in our headers, which mutes that conversation.
import { createHmac, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, configured, userDb } from "@/lib/server/db";
import { readToken, sendDue, sendSms, smsReady } from "@/lib/server/relay";
import { tellVouchers } from "@/lib/server/notices";
import { org } from "@/lib/config";
export const maxDuration = 60;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const hash = (s: string) => createHmac("sha256", process.env.CODE_SECRET!).update("phone:" + s).digest("hex");
export async function POST(req: Request) {
  if (!configured) return bad("Not set up yet.", 503);
  const db = adminDb(), u = new URL(req.url).searchParams.get("u");
  if (u !== null) {
    const k = readToken(u, process.env.RELAY_SECRET ?? ""); if (!k) return bad("That link isn't valid.", 403);
    const { data: c } = await db.from("connections").select("from_id,to_id").eq("id", k.connection).maybeSingle();
    // Ignores a second click, and never turns a block into a mute.
    if (c) { const { error } = await db.from("contact_mutes").upsert({ connection_id: k.connection, profile_id: k.side === "from" ? c.from_id : c.to_id, how: "muted" }, { onConflict: "connection_id,profile_id", ignoreDuplicates: true }); if (error) return bad("Try again.", 500); }
    return NextResponse.json({ ok: true });
  }
  const { data: { user } } = await (await userDb()).auth.getUser(); if (!user) return bad("Sign in first.", 401);
  const b = (await req.json().catch(() => ({}))) as { phone?: unknown; code?: unknown };
  if (typeof b.phone === "string") {
    if (!smsReady() || !process.env.CODE_SECRET) return bad("Texts aren't set up on this site yet. Email works.", 503);
    const code = String(randomInt(1e5, 1e6)), { data: no, error } = await db.rpc("start_phone_code", { uid: user.id, num: b.phone, hash: hash(user.id + code) });
    if (error) return bad("Couldn't create a code. Try again.", 500); if (no) return bad(no as string);
    const sid = await sendSms(b.phone, `Your ${org.short} code is ${code}. It works for 15 minutes.`).catch(() => null);
    return sid === null ? bad("That number didn't take our text. Check it, or stay with email.", 502) : NextResponse.json({ ok: true });
  }
  if (typeof b.code === "string") {
    if (!process.env.CODE_SECRET) return bad("Not set up yet.", 503);
    const { data: no, error } = await db.rpc("check_phone_code", { uid: user.id, hash: hash(user.id + b.code.trim()) });
    return error ? bad("Couldn't check that. Try again.", 500) : no ? bad(no as string) : NextResponse.json({ ok: true });
  }
  await tellVouchers(db);
  return NextResponse.json(await sendDue(db, { by: user.id }));
}
/** A person following the unsubscribe link by hand. Opening a link never changes anything, because mail scanners open links too. */
export function GET(req: Request) { const k = readToken(new URL(req.url).searchParams.get("u") ?? "", process.env.RELAY_SECRET ?? ""); return NextResponse.redirect(new URL("/account/inbox" + (k ? "?t=" + k.connection : ""), process.env.NEXT_PUBLIC_SITE_URL ?? req.url)); }
