import type { NextConfig } from "next";
const config: NextConfig = {
  redirects: async () => [{ source: "/history", destination: "/schools", permanent: true }, { source: "/history/:id", destination: "/schools/:id", permanent: true }, { source: "/community", destination: "/schools", permanent: true }, { source: "/news", destination: "/", permanent: true }],
  headers: async () => [{ source: "/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }] }],
};
export default config;
