// Scheduled jobs. They read public pages, slowly, under their own name. They never sign in, fill in or submit anything.
import type { News } from "../types";
import { checkForm } from "../formcheck";
const UA = `USMSAA-bot/1.0 (+${process.env.NEXT_PUBLIC_SITE_URL ?? "https://github.com/judecutler/USMSAA"})`;

/** Enough of robots.txt for our own agent and "*": longest matching rule wins. */
export function robotsAllow(txt: string, path: string, agent = "usmsaa-bot"): boolean {
  const groups: { agents: string[]; rules: [boolean, string][] }[] = []; let open = false;
  for (const raw of txt.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(raw); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") { if (!open) groups.push({ agents: [], rules: [] }); groups.at(-1)!.agents.push(v.toLowerCase()); open = true; }
    else { open = false; if (v) groups.at(-1)?.rules.push([k === "allow", v]); }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.includes(a))), rules = (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  const hit = rules.filter(([, p]) => new RegExp("^" + p.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\$$/, "$$")).test(path)).sort((a, b) => b[1].length - a[1].length || +b[0] - +a[0])[0];
  return hit ? hit[0] : true;
}
export async function read(url: string): Promise<string> {
  const u = new URL(url), opt = { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) };
  const r = await fetch(u.origin + "/robots.txt", opt).catch(() => null);
  if (r?.ok && !robotsAllow(await r.text(), u.pathname + u.search)) throw new Error("robots.txt asks bots not to read this page");
  const p = await fetch(url, opt); if (!p.ok) throw new Error("HTTP " + p.status);
  if (!/html/.test(p.headers.get("content-type") ?? "")) throw new Error("not a web page");
  return (await p.text()).slice(0, 3e6);
}
const clean = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&(rsquo|lsquo|#39|apos);/g, "’").replace(/&(l|r)dquo;/g, (_, x) => (x === "l" ? "“" : "”")).replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

export const newsSources = [
  { source: "DoDEA", page: "https://www.dodea.edu/news/around-dowea", link: /^https:\/\/www\.dodea\.edu\/news\/(articles|press-releases)\/[\w-]+$/ },
  // Stars and Stripes puts the date in the link. Only stories that name the schools are kept.
  ...["sports/pacific/", "sports/europe/", "theaters/asia_pacific/", "theaters/europe/"].map((p) => ({ source: "Stars and Stripes", page: "https://www.stripes.com/" + p, link: /^https:\/\/www\.stripes\.com\/.+\/\d{4}-\d{2}-\d{2}\/.+\.html$/, about: /do[dw]ea|far.east|dodds|military.(kid|child|brat|teen)/i })),
];
/** Headline and link only. We never copy the story. */
export function findStories(html: string, s: { source: string; page: string; link: RegExp; about?: RegExp }, today = new Date()): News[] {
  const out = new Map<string, News>();
  for (const m of html.matchAll(/<a\b[^>]*?href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    let url: string; try { url = new URL(m[1].replace(/&amp;/g, "&"), s.page).href.split("?")[0]; } catch { continue; }
    const title = clean(m[2]); if (!s.link.test(url) || title.length < 18 || title.length > 220 || (s.about && !s.about.test(title + " " + url))) continue;
    const near = html.slice(m.index! + m[0].length, m.index! + m[0].length + 700).split(/<a\b/i)[0], before = html.slice(Math.max(0, m.index! - 300), m.index!);
    const iso = /\/(\d{4}-\d{2}-\d{2})\//.exec(url)?.[1] ?? /datetime="(\d{4}-\d{2}-\d{2})/.exec(near)?.[1] ?? [...before.matchAll(/datetime="(\d{4}-\d{2}-\d{2})/g)].at(-1)?.[1];
    const text = /\b(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}\b/.exec(clean(near))?.[0];
    const published = iso ?? (text ? new Date(text + " UTC").toISOString().slice(0, 10) : today.toISOString().slice(0, 10));
    if (!out.has(url)) out.set(url, { url, title, source: s.source, published });
  }
  return [...out.values()];
}
export function describe(html: string) {
  const r = checkForm(html);
  return { ...r, note: r.verdict === "blocked" ? `the address form has no ${r.missing.join(", ")}` : r.verdict === "wording" ? `the rules mention “${r.phrases[0]}”` : r.verdict === "ok" ? "the address form accepts AA, AE and AP" : null };
}
