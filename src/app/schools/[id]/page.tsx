import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Schools } from "@/views/Schools";
import { bases } from "@/data/bases";
import { resolvePlace, schools } from "@/data/schools";
type P = { params: Promise<{ id: string }> };
export const generateStaticParams = () => [...schools, ...bases].map((b) => ({ id: b.id }));
export async function generateMetadata({ params }: P): Promise<Metadata> { const r = resolvePlace((await params).id); return r ? { title: r.school.name, description: `${r.school.name}, ${r.base.name}, ${r.base.place}. History, alumni, Far East and Euros titles, records and news.`, alternates: { canonical: "/schools/" + r.school.id } } : {}; }
export default async function Page({ params }: P) { const { id } = await params; if (!resolvePlace(id)) notFound(); return <Schools id={id} />; }
