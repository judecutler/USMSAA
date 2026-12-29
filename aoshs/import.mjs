// Brings in AOSHS's own words, exactly as they stand on aoshs.org. Run it only after AOSHS has agreed: their terms say visitors may not copy the site.
//   node aoshs/import.mjs --aoshs-agreed        then: node aoshs/build.mjs
// It reads slowly on purpose, about one page a second, and picks up where it stopped if you run it again.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "node-html-parser";
const out = new URL("data/import.json", import.meta.url), PAGES = ["about/our-mission", "about/why-wichita", "about/dr-thomas-drysdale", "about/volunteer-board", "collections/berlin-wall", "faq", "by-laws", "privacy-policy"], keep = { P: "p", LI: "li", UL: "ul", OL: "ol", H2: "h2", H3: "h3", H4: "h3", STRONG: "b", B: "b", EM: "i", I: "i", BR: "br", TABLE: "table", TR: "tr", TD: "td", TH: "th" };
const esc = (t) => t.replace(/&(?![#\w]+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** The words and their structure, nothing else: no scripts, styles, pictures or links back to the old site. */
export function words(html, title) {
  const d = parse(html); for (const e of d.querySelectorAll("script,style,noscript,header,footer,nav,form,iframe,.off-canvas")) e.remove();
  const walk = (n) => n.nodeType === 3 ? esc(n.text.replace(/\s+/g, " ")) : n.nodeType !== 1 && n.tagName ? "" : (() => { const inner = n.childNodes.map(walk).join(""), t = keep[n.tagName]; if (n.tagName === "A") { const h = n.getAttribute("href") ?? ""; return /^https?:/.test(h) && !/aoshs\.org|pinterest/.test(h) ? `<a href="${h.replace(/"/g, "&quot;")}">${inner}</a>` : inner; } return !t ? inner : t === "br" ? "<br>" : inner.trim() ? `<${t}>${inner.trim()}</${t}>` : ""; })();
  const body = walk(d.querySelector(".off-canvas-content") ?? d).replace(/Share This:[\s\S]*$/, "").replace(/<h2>\s*Join AOSHS[\s\S]*$/, "").replace(/(<\/?(?:p|ul|ol|li|h2|h3|table|tr)>)\s+/g, "$1").trim();
  return (title ? `<h2>${title}</h2>` : "") + body;
}
if (process.argv[1]?.endsWith("import.mjs")) {
  if (!process.argv.includes("--aoshs-agreed")) { console.error("Ask AOSHS first. Once they agree, run: node aoshs/import.mjs --aoshs-agreed"); process.exit(1); }
  const have = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { pages: {}, histories: {} }, names = { "about/our-mission": "Our mission", "about/why-wichita": "Why Wichita", "about/dr-thomas-drysdale": "", "about/volunteer-board": "The board", "collections/berlin-wall": "The Berlin Wall in Wichita", faq: "Questions", "by-laws": "By-laws", "privacy-policy": "Privacy" };
  const get = async (p) => { await new Promise((r) => setTimeout(r, 1000)); const r = await fetch(`https://aoshs.org/${p}/`); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.text(); }, save = () => writeFileSync(out, JSON.stringify(have));
  for (const p of PAGES) if (!have.pages[p]) { have.pages[p] = words(await get(p), names[p]); save(); console.log(p); }
  let code = ""; for (const l of readFileSync(new URL("data/schools.txt", import.meta.url), "utf8").trim().split("\n")) { if (l[0] === "#") { code = l.slice(1); continue; } const id = l.split("|")[0]; if (have.histories[id] || code === "us/zz") continue; try { have.histories[id] = words(await get(`collections/school-histories/${code}/${id}`), "").replace(/^[\s\S]*?(?:Closed:\s*\d{4}|OPEN)\s*(?:<\/\w+>)*/, ""); save(); } catch (e) { console.log("skipped", e.message); } }
  console.log(`${Object.keys(have.pages).length} pages and ${Object.keys(have.histories).length} histories, word for word. Now run: node aoshs/build.mjs`);
}
