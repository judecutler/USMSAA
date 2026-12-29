// Twilio calls this for each text sent to our number.
import { NextResponse } from "next/server";
import { adminDb, configured } from "@/lib/server/db";
import { takeSms, twilioOk } from "@/lib/server/relay";
export const maxDuration = 60;
const say = (t: string) => new NextResponse(`<?xml version="1.0" encoding="UTF-8"?><Response>${t ? `<Message>${t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)}</Message>` : ""}</Response>`, { headers: { "content-type": "text/xml" } });
export async function POST(req: Request) {
  const f = Object.fromEntries(new URLSearchParams(await req.text()));
  // Signed over the public address Twilio was given, which differs from req.url behind a proxy.
  if (!twilioOk(req.headers.get("x-twilio-signature"), (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "") + "/api/inbound/sms", f, process.env.TWILIO_AUTH_TOKEN)) return new NextResponse("Not allowed", { status: 401 });
  if (!configured || !f.MessageSid || !f.From) return say("");
  return say(await takeSms(adminDb(), { id: f.MessageSid, from: f.From, body: (f.Body ?? "").slice(0, 4000), media: +(f.NumMedia ?? 0) || 0, opt: f.OptOutType }));
}
