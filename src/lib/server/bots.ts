// Scheduled jobs. They read public pages, slowly, under their own name. They never sign in, fill in or submit anything.
import { lookup } from "node:dns/promises";
import { BlockList } from "node:net";
import type { News } from "../types";
import { checkForm } from "../formcheck";
import { datesIn, type Seen, type Verdict } from "../corrections";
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
const inside = new BlockList(); for (const [n, b] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16]] as const) inside.addSubnet(n, b); for (const [n, b] of [["::", 127], ["fc00::", 7], ["fe80::", 10]] as const) inside.addSubnet(n, b, "ipv6");
const robots = new Map<string, { at: number; txt: string }>();
/** Follows redirects by hand, so that robots.txt is asked at every stop. With `host`, leaving that host is an error. */
export async function read(url: string, host?: string): Promise<string> {
  for (let hop = 0, at = url; hop < 6; hop++) {
    const u = new URL(at), opt = { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) };
    if (!/^https?:$/.test(u.protocol) || u.port || u.username || !/\.[a-z][a-z0-9-]*$/i.test(u.hostname) || /\.(local|internal|localhost)$/i.test(u.hostname)) throw new Error("not a public web address");
    if (host && u.hostname !== host) throw new Error("the page moved to another site");
    if ((await lookup(u.hostname, { all: true }).catch(() => [])).some((a) => inside.check(a.address, a.family === 6 ? "ipv6" : "ipv4"))) throw new Error("not a public web address");
    let r = robots.get(u.origin);
    if (!r || Date.now() - r.at > 6e5) { const got = await fetch(u.origin + "/robots.txt", { ...opt, redirect: "manual" }).catch(() => null); r = { at: Date.now(), txt: got?.ok ? await got.text() : "" }; if (got) robots.set(u.origin, r); }
    if (!robotsAllow(r.txt, u.pathname + u.search)) throw new Error("robots.txt asks bots not to read this page");
    const p = await fetch(at, { ...opt, redirect: "manual" }), to = p.headers.get("location");
    if (p.status >= 300 && p.status < 400 && to) { at = new URL(to, at).href; continue; }
    if (!p.ok) throw new Error("HTTP " + p.status);
    if (!/html/.test(p.headers.get("content-type") ?? "")) throw new Error("not a web page");
    return (await p.text()).slice(0, 3e6);
  }
  throw new Error("too many redirects");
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

// Reading a program's own page to check a member's correction --------------------------------------
/** Visible text with one line per block, so that a table row or a paragraph stays together and its neighbour stays apart. */
export const pageText = (html: string) => html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|select|svg)\b[\s\S]*?<\/\1>/gi, " ").replace(/\s+/g, " ").replace(/<\/?(p|div|li|ul|ol|tr|table|h[1-6]|br|dt|section|article|header|footer|main|nav|aside)\b[^>]*>/gi, "\n").split("\n").map(clean).filter(Boolean).join("\n");

// What a date on the page is for. The nearest of these words decides.
const CUE = /(?<yes>deadline|\bdue\b|\bclos(?:es?|ing)\b|\bappl(?:y|ications?)\b[^.;\n]{0,40}\b(?:by|before|until|through)\b|submi(?:t|tted|ssions?)\b|postmark|\breceived\b|\baccepted\b|no later than|last day)|(?<no>award|announc|notif|winner|recipient|finalist|semifinal|select|open|begin|\bstart|launch|ceremony|interview|webinar|publish|posted|updated|reviewed|\bborn\b|birth|disburse|payment|decision|reference|recommendation|transcript)/gi;
const ABBR = /(?<!\b(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|u\.s|a\.m|p\.m|no))[.!?]\s+(?=[A-Z“"])|;\s*/i;
function isDeadline(lines: string[], i: number, d: Seen, all: Seen[]): boolean {
  const line = lines[i]; let from = 0, to = line.length;
  for (const x of line.matchAll(new RegExp(ABBR, "gi"))) { if (x.index + x[0].length <= d.from) from = x.index + x[0].length; else if (x.index >= d.to) { to = x.index; break; } }
  const before = line.slice(from, d.from), after = line.slice(d.to, to), prev = all.filter((o) => o.to <= d.from).at(-1), next = all.find((o) => o.from >= d.to);
  const range = /^\s*(?:,|\([^)]*\))?\s*(?:-|–|—|to|through|thru|until|and)\s*(?:\w+day,?\s*)?$/i;
  if (next && next.from <= to && range.test(line.slice(d.to, next.from)) && !/\band\b/.test(line.slice(d.to, next.from))) return false; // the first day of a period
  if (prev && prev.from >= from && range.test(line.slice(prev.to, d.from)) && /open|accept|appl|period|window|submi/i.test(line.slice(from, prev.from)) && !/award|announc/i.test(line.slice(from, prev.from))) return true; // the last day of one
  if (/\b(from|between|after)\s*$/i.test(before)) return false;
  const near = [...before.matchAll(CUE)].at(-1); if (near) return !!near.groups!.yes;
  const said = [...after.slice(0, 80).matchAll(CUE)][0]; if (said) return !!said.groups!.yes;
  // A heading on the line above, as long as that line isn't about a date of its own.
  const head = !before.trim() && i > 0 && lines[i - 1].length < 80 && !datesIn(lines[i - 1]).length ? [...lines[i - 1].matchAll(CUE)].at(-1) : null;
  return !!head?.groups!.yes;
}
const flat = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}$'%]+/gu, " ").trim();
const money = (s: string) => [...s.matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)\s*(k\b|thousand\b|million\b|m\b)?|(?<![\d$,.])(\d[\d,]*)\s*(?:usd|(?:u\.?s\.? )?dollars)\b/gi)].map((m) => +(m[1] ?? m[3]).replace(/,/g, "") * (/^k|^t/i.test(m[2] ?? "") ? 1e3 : m[2] ? 1e6 : 1));
/** Does the page say this? Only a clear yes counts: a deadline must be called one, and an amount must match to the dollar. */
export function findValue(text: string, field: string, value: string | null): boolean {
  if (!value) return false;
  if (field === "deadline") {
    const [y, m, d] = value.split("-").map(Number), lines = text.split("\n");
    return lines.some((l, i) => { const all = datesIn(l); return all.some((x) => x.m === m && x.d === d && (x.y === null || x.y === y) && isDeadline(lines, i, x, all)); });
  }
  if (field === "amount") { const want = money(value), have = new Set(money(text)); if (want.length) return want.every((n) => have.has(n)); }
  if (field === "amount" || field === "who") { const v = flat(value); return v.length >= 12 && ` ${flat(text)} `.includes(` ${v} `); }
  return false; // grade levels and overseas rules are a reading of the page, not a phrase on it
}
export function verdict(text: string, field: string, current: string | null, proposed: string): Verdict {
  const now = findValue(text, field, current), next = findValue(text, field, proposed);
  return next && !now ? "agrees" : now && !next ? "disagrees" : "unsure";
}

/** The picture a story offers for sharing. Logos, icons and house default pictures say nothing about the story, so they are skipped. */
export function findImage(html: string, page: string): string | null {
  const metas = [...html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)].map((m) => { const a = Object.fromEntries([...m[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((x) => [x[1].toLowerCase(), x[2] ?? x[3]])); return { k: (a.property ?? a.name ?? "").toLowerCase(), v: (a.content ?? "").replace(/&amp;|&#0?38;/g, "&").trim() }; });
  const found: { url: string; w?: number; h?: number }[] = [];
  for (const { k, v } of metas) {
    if (/^(og:image(:url|:secure_url)?|twitter:image(:src)?)$/.test(k) && v) { try { const u = new URL(v, page); const last = found.at(-1); if (last && k.startsWith("og:image:") && last.url.replace(/^http:/, "https:") === u.href) last.url = u.href; else found.push({ url: u.href }); } catch { /* not an address */ } }
    else if (k === "og:image:width" && found.length) found.at(-1)!.w = +v; else if (k === "og:image:height" && found.length) found.at(-1)!.h = +v;
  }
  return found.find(({ url, w, h }) => {
    const u = new URL(url), file = decodeURIComponent(u.pathname.replace(/%(?![\da-f]{2})/gi, "")).toLowerCase();
    return u.protocol === "https:" && url.length <= 1000 && !/\.(svg|gif|ico)$/.test(file) && !/logo|favicon|placeholder|sprite|\b(icon|seal|crest|avatar|default|blank|generic|fallback|opengraph|social)\b|(default|social|share|og)[-_ ]?(image|img|card|share|share-image|graphic|thumb)|site[-_]?image/.test(file.replace(/_/g, "-"))
      && !(w && w < 400) && !(h && h < 200) && !(w && h && (w / h > 3.2 || w / h < 0.5));
  })?.url ?? null;
}
