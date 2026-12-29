import type { Metadata, Viewport } from "next";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import { Provider } from "@/lib/store";
import { Shell } from "@/components/ui";
import { org } from "@/lib/config";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: `${org.short}: find people from your DoDEA school`, template: `%s | ${org.short}` },
  description: "The alumni network for everyone who went to a DoDEA, DoDDS or DDESS school. Find classmates, mentors, scholarships that accept APO addresses, and the history of your school.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><head><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hepta+Slab:wght@600;700&family=Public+Sans:wght@400;500;600;700&display=swap" /></head>
    <body><Provider><Shell>{children}</Shell></Provider></body></html>;
}
