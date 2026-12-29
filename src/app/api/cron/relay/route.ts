// Sends anything still waiting: texts held for the morning, and mail that failed the first time.
import { NextResponse } from "next/server";
import { adminDb, configured, cronAllowed } from "@/lib/server/db";
import { dropUnfinished, tellVouchers } from "@/lib/server/notices";
import { sendDue } from "@/lib/server/relay";
export const maxDuration = 300;
export async function GET(req: Request) {
  if (!configured || !cronAllowed(req)) return new NextResponse("Not allowed", { status: 401 });
  const total = { sent: 0, later: 0, failed: 0 };
  for (let i = 0; i < 10; i++) { const r = await sendDue(adminDb(), { limit: 25 }), n = r.sent + r.later + r.failed; total.sent += r.sent; total.later += r.later; total.failed += r.failed; if (n < 25) break; }
  return NextResponse.json({ ...total, vouchers: await tellVouchers(adminDb()), dropped: await dropUnfinished(adminDb()) });
}
