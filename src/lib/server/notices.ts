import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { org } from "../config";
const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Asks members, by email, whether they knew someone. Most people visit monthly, so waiting on the site would leave newcomers stuck. */
export async function tellVouchers(db: SupabaseClient, limit = 20): Promise<number> {
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) return 0;
  const { data } = await db.from("vouches").update({ told_at: new Date().toISOString() }).is("told_at", null).eq("state", "asked").select("id,note,requester,voucher").limit(limit);
  let sent = 0;
  for (const v of data ?? []) {
    try {
      const [{ data: who }, { data: to }] = await Promise.all([db.from("profiles").select("full_name,school,class_year").eq("id", v.requester).single(), db.auth.admin.getUserById(v.voucher)]);
      if (!who || !to.user?.email) continue;
      const name = [who.full_name, who.school && `(${[who.school, who.class_year].filter(Boolean).join(", ")})`].filter(Boolean).join(" "), url = site() + "/account/card";
      const text = `${name} says you knew each other and asked you to confirm they went to a DoDEA school.\n\nTheir note: ${v.note}\n\nSay yes, no, or that you don't remember: ${url}\n\nYou can ignore this. They won't be told why. ${org.long} is independent and not part of DoDEA.`;
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": "vouch-" + v.id }, body: JSON.stringify({ from: process.env.MAIL_FROM, to: to.user.email, subject: `Did you know ${who.full_name}?`, text, html: `<p>${esc(text).replace(/\n\n/g, "</p><p>").replace(esc(url), `<a href="${esc(url)}">${esc(url)}</a>`)}</p>` }) });
      if (!r.ok) throw new Error("mail " + r.status);
      sent++;
    } catch { await db.from("vouches").update({ told_at: null }).eq("id", v.id); }
  }
  return sent;
}
/** Accounts that never answered the first questions, including anyone turned away for being under 13, are deleted after a week. */
export async function dropUnfinished(db: SupabaseClient): Promise<number> {
  const { data } = await db.from("profiles").select("id").is("adult_on", null).eq("full_name", "New member").lt("created_at", new Date(Date.now() - 7 * 864e5).toISOString()).limit(100);
  for (const p of data ?? []) await db.auth.admin.deleteUser(p.id);
  return data?.length ?? 0;
}
