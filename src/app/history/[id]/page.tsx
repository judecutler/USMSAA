import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BasePage } from "@/views/History";
import { baseById, bases } from "@/data/bases";
type P = { params: Promise<{ id: string }> };
export const generateStaticParams = () => bases.map((b) => ({ id: b.id }));
export async function generateMetadata({ params }: P): Promise<Metadata> { const b = baseById((await params).id); return b ? { title: `${b.name} school history`, description: `${b.schools.join(", ")}. History, alumni and memories from ${b.name}, ${b.place}.` } : {}; }
export default async function Page({ params }: P) { const { id } = await params; if (!baseById(id)) notFound(); return <BasePage id={id} />; }
