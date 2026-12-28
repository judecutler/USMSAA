import type { MetadataRoute } from "next";
import { bases } from "@/data/bases";
import { configured, publicDb } from "@/lib/server/db";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const at = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const people = configured ? (await publicDb().from("directory").select("slug").limit(45000)).data ?? [] : [];
  return ["", "/members", "/scholarships", "/history", "/news", "/safety", "/join", ...bases.map((b) => "/history/" + b.id), ...people.map((p) => "/members/" + p.slug)].map((p) => ({ url: at + p }));
}
