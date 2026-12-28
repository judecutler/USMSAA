"use client";
// Links for the Next.js site. The chat preview swaps this file for demo/nav.tsx, which uses #hash routes.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
export { Link };
export const usePath = () => usePathname() ?? "/";
export const useGo = () => { const r = useRouter(); return (to: string) => r.push(to); };
