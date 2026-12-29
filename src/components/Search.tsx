"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useGo } from "@/lib/nav";
import { useLoad } from "@/lib/store";
import { find, groups, index, type Corpus, type Hit } from "@/lib/search";
import { loadBooks } from "@/lib/yearbooks";
import { Icon } from "./icons";
const none: Corpus = { members: [], posts: [], news: [], scholarships: [], results: [] };
export function Search() {
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [at, setAt] = useState(-1), [more, setMore] = useState(""), [used, setUsed] = useState(false), box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), go = useGo();
  // Nothing is fetched until someone goes to search.
  const [c, loaded] = useLoad<Corpus>(async (a) => { if (!used) return none; const [members, posts, news, scholarships, results] = await Promise.all([a.members(), a.posts(), a.news(), a.scholarships(), a.results(), loadBooks()]); return { members, posts, news, scholarships, results }; }, none, [used]);
  const rows = useMemo(() => index(c), [c]), hits = useMemo(() => find(rows, q), [rows, q]);
  const shown = groups.map((g) => { const l = hits.filter((h) => h.group === g); return { g, n: l.length, l: l.slice(0, more === g ? 40 : 3) }; }).filter((x) => x.n).sort((a, b) => hits.indexOf(a.l[0]) - hits.indexOf(b.l[0])), flat = shown.flatMap((x) => x.l);
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); input.current?.focus(); } };
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("keydown", key); addEventListener("pointerdown", out); return () => { removeEventListener("keydown", key); removeEventListener("pointerdown", out); };
  }, []);
  const close = () => { setOpen(false); setQ(""); setAt(-1); setMore(""); input.current?.blur(); };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") close();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((at + (e.key === "ArrowDown" ? 1 : flat.length - (at < 0 ? 0 : 1)) + flat.length) % (flat.length || 1)); }
    if (e.key === "Enter") { e.preventDefault(); const h = flat[Math.max(at, 0)]; if (!h) return; if (h.out) document.getElementById("hit" + Math.max(at, 0))?.click(); else { go(h.href); close(); } }
  };
  const item = (h: Hit) => { const i = flat.indexOf(h), p = { id: "hit" + i, role: "option", "aria-selected": i === at, onPointerMove: () => setAt(i), onClick: close, children: <><b>{h.title}</b><span>{h.sub}</span></> }; return h.out ? <a key={i} href={h.href} target="_blank" rel="noopener" {...p} /> : <Link key={i} href={h.href} {...p} />; };
  return <div className="find" ref={box} role="search"><Icon n="search" s={20} />
    <input ref={input} id="find" type="search" role="combobox" aria-expanded={open && !!q} aria-controls="hits" aria-activedescendant={at >= 0 ? "hit" + at : undefined} aria-label="Search people, schools, scholarships and news" placeholder="Search people, schools, scholarships" autoComplete="off" value={q} onFocus={() => { setUsed(true); setOpen(true); }} onChange={(e) => { setQ(e.target.value); setAt(-1); setMore(""); setOpen(true); }} onKeyDown={keys} />
    {open && q.trim() && <div className="hits" id="hits" role="listbox">{shown.map(({ g, n, l }) => <div key={g} role="group" aria-label={g}><div className="grp">{g}{n > l.length && <button onClick={() => setMore(g)}>Show all {n}</button>}</div>{l.map(item)}</div>)}{!flat.length && <p>{loaded && c !== none ? `Nothing for “${q}”. Try a base, a surname or a class year.` : "Searching"}</p>}</div>}
  </div>;
}
