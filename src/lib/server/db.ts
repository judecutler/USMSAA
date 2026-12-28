import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const configured = !!url;
/** Sees only what a signed-out visitor sees. Used for pages search engines read. */
export const publicDb = () => createClient(url, anon, { auth: { persistSession: false } });
/** Full access. Only for the verification codes and the scheduled jobs. */
export const adminDb = () => createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
export async function userDb() {
  const jar = await cookies();
  return createServerClient(url, anon, { cookies: { getAll: () => jar.getAll(), setAll: (l) => l.forEach((c) => jar.set(c.name, c.value, c.options)) } });
}
export const cronAllowed = (r: Request) => !!process.env.CRON_SECRET && r.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
