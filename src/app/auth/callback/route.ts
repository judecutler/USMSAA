import { NextResponse, type NextRequest } from "next/server";
import { userDb } from "@/lib/server/db";
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code"), next = req.nextUrl.searchParams.get("next") ?? "/account";
  if (code) { const { error } = await (await userDb()).auth.exchangeCodeForSession(code); if (!error) return NextResponse.redirect(new URL(/^\/(?![/\\])[^\\\s]*$/.test(next) ? next : "/account", req.nextUrl.origin)); }
  return NextResponse.redirect(new URL("/signin", req.nextUrl.origin));
}
