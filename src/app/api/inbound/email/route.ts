// Resend calls this when someone writes to reply+<token>@REPLY_DOMAIN. The call holds no text, so we fetch the message by id.
import { NextResponse } from "next/server";
import { adminDb, configured } from "@/lib/server/db";
import { svixOk, takeEmail, tokenIn } from "@/lib/server/relay";
export const maxDuration = 60;
type Got = { from: string; to?: string[]; cc?: string[]; received_for?: string[]; subject?: string; text?: string | null; html?: string | null; headers?: Record<string, string>; attachments?: unknown[]; authentication?: { dmarc?: string } | null };
export async function POST(req: Request) {
  const raw = await req.text(); if (raw.length > 1e6 || !svixOk(req.headers, raw, process.env.RESEND_WEBHOOK_SECRET)) return new NextResponse("Not allowed", { status: 401 });
  if (!configured || !process.env.RELAY_SECRET || !process.env.REPLY_DOMAIN) return new NextResponse("Not set up", { status: 503 });
  let e: { type?: string; data?: { email_id?: string } }; try { e = JSON.parse(raw); } catch { return new NextResponse("Bad request", { status: 400 }); }
  const id = e.data?.email_id; if (e.type !== "email.received" || !id || !/^[\w-]+$/.test(id)) return NextResponse.json({ ignored: true });
  // An error here answers 500, and Resend tries again later. A message already stored is recognised by its id.
  const r = await fetch("https://api.resend.com/emails/receiving/" + id, { headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(15_000) }); if (!r.ok) return new NextResponse("Couldn't fetch it", { status: 502 });
  const m = (await r.json()) as Got, to = [...(m.to ?? []), ...(m.cc ?? []), ...(m.received_for ?? [])]; if (!tokenIn(to, process.env.REPLY_DOMAIN)) return NextResponse.json({ ignored: true });
  return NextResponse.json({ result: await takeEmail(adminDb(), { id, from: m.from, to, subject: m.subject ?? "", text: m.text ?? null, html: m.html ?? null, headers: m.headers ?? {}, attachments: m.attachments?.length ?? 0, dmarc: m.authentication?.dmarc }) });
}
