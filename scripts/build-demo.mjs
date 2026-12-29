// Builds the whole site, in demo mode, into one HTML file: dist-demo/index.html
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname, img = (n) => JSON.stringify("data:image/jpeg;base64," + readFileSync(root + "public/" + n).toString("base64"));
const r = await build({ entryPoints: [root + "demo/main.tsx"], bundle: true, write: false, format: "iife", target: "es2022", jsx: "automatic", minify: true, charset: "utf8", tsconfig: root + "tsconfig.json",
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_SUPABASE_URL": '""', "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '""', "process.env.NEXT_PUBLIC_FIELD_PHOTO": img("field.jpg"), "process.env.NEXT_PUBLIC_CAMPUS_PHOTO": img("campus.jpg") },
  plugins: [{ name: "demo", setup(b) { b.onResolve({ filter: /lib\/nav$/ }, () => ({ path: root + "demo/nav.tsx" })); b.onResolve({ filter: /^\.\/live$/ }, () => ({ path: root + "demo/no-live.ts" })); } }] });
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"), css = readFileSync(root + "src/app/globals.css", "utf8");
mkdirSync(root + "dist-demo", { recursive: true });
writeFileSync(root + "dist-demo/index.html", `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>USMSAA alumni site preview</title><meta name="claude:search" content="Clickable preview of an alumni network for people who went to DoDEA, DoDDS and DDESS schools on military bases. Search sample members, see a heat map of where alumni live, slide through the years on a map of active and defunct schools, and browse scholarships by grade level. Purple and dandelion yellow, with a dandelion illustration."><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hepta+Slab:wght@600;700&family=Public+Sans:wght@400;500;600;700&display=swap"><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`);
console.log("dist-demo/index.html", Math.round((js.length + css.length) / 1024) + " KB");
