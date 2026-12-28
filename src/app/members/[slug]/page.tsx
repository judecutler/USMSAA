import type { Metadata } from "next";
import { cache } from "react";
import { Profile } from "@/views/Members";
import { configured, publicDb } from "@/lib/server/db";
import type { Member } from "@/lib/types";
export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }> };
// Read as a signed-out visitor, so the database returns nothing for a private or under-18 profile.
const load = cache(async (slug: string) => (configured ? ((await publicDb().from("directory").select("*").eq("slug", slug).maybeSingle()).data as Member | null) : null));
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const m = await load((await params).slug);
  if (!m) return { title: "Member", robots: { index: false, follow: false } };
  return { title: [m.full_name, m.school].filter(Boolean).join(", "), description: m.headline ?? undefined, alternates: { canonical: `/members/${m.slug}` } };
}
export default async function Page({ params }: P) {
  const { slug } = await params, m = await load(slug);
  const ld = m && { "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: { "@type": "Person", name: m.full_name, description: m.headline, jobTitle: m.career[0]?.title, alumniOf: [m.school, ...m.education.map((e) => e.school)].filter(Boolean).map((name) => ({ "@type": "EducationalOrganization", name })), sameAs: m.linkedin ? [m.linkedin] : undefined } };
  return <>{ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}<Profile slug={slug} initial={m} /></>;
}
