import { Account } from "@/views/Account";
export const metadata = { title: "Your account" };
export default async function Page({ params }: { params: Promise<{ tab: string }> }) { return <Account start={(await params).tab} />; }
