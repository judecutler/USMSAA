import type { Metadata } from "next";
import { Archive } from "@/views/Archive";
type P = { params: Promise<{ id: string }> };
const title = (id: string) => id.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: title((await params).id) }; }
export default async function Page({ params }: P) { return <Archive id={(await params).id} />; }
