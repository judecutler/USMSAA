import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Schools } from "@/views/Schools";
import { baseById, bases } from "@/data/bases";
type P = { params: Promise<{ id: string }> };
export const generateStaticParams = () => bases.map((b) => ({ id: b.id }));
export async function generateMetadata({ params }: P): Promise<Metadata> { const b = baseById((await params).id); return b ? { title: `${b.name} schools`, description: `${b.schools.join(", ")}. History, alumni and news from ${b.name}, ${b.place}.` } : {}; }
export default async function Page({ params }: P) { const { id } = await params; if (!baseById(id)) notFound(); return <Schools id={id} />; }
