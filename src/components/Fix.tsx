"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { levelOrder, normalise, overseasText, show } from "@/lib/corrections";
import type { Api, Change, Fix, FixKind } from "@/lib/types";
import { schoolById } from "@/data/schools";
import { SchoolInput } from "./ui";

// Many facts on one page ask the same question, so it is fetched once per refresh.
type Loaded = [Fix[], Change[]];
const cache = new WeakMap<Api, { tick: number; p: Promise<Loaded> }>(), none: Loaded = [[], []];
const load = (api: Api, tick: number) => { let c = cache.get(api); if (c?.tick !== tick) cache.set(api, (c = { tick, p: Promise.all([api.fixes().catch(() => []), api.changes().catch(() => [])]) })); return c.p; };
export const byWhom = (c: Pick<Change, "by" | "votes">) => (c.by === "moderator" ? "a moderator" : `${c.votes} members` + (c.by === "bot" ? " and the program’s own page" : ""));

const css = `.fxw{position:relative}.fx{position:relative;display:inline-block;max-width:100%;padding:0;border:0;background:none;color:inherit;font:inherit;letter-spacing:inherit;text-align:inherit;cursor:pointer;text-decoration:underline dotted transparent 2px;text-underline-offset:5px}
.fx:after{content:"";position:absolute;left:0;right:0;top:50%;height:44px;min-width:44px;transform:translateY(-50%)}.fx.b:before{content:"";position:absolute;left:0;right:0;bottom:-5px;border-bottom:2px dotted transparent}
.fx:hover,.fx:focus-visible,.fx.open{text-decoration-color:currentColor}.fx.fx.b{text-decoration:none}.fx.b:hover:before,.fx.b:focus-visible:before,.fx.b.open:before{border-color:var(--violet-ink)}
.fxs{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fxn{display:block;font:500 14px/1.4 var(--sans);letter-spacing:0;color:var(--soft);margin-top:4px}.fxn button{min-height:44px;padding:0 8px 0 0;border:0;background:none;color:var(--violet-ink);font:600 14px var(--sans);text-decoration:underline;text-underline-offset:3px;cursor:pointer}.fxn .bad{color:var(--bad)}
.fxe{display:grid;gap:8px;max-width:540px;font:400 16px/1.4 var(--sans);letter-spacing:0;text-align:left}.sch>div:last-child .fxe{margin-left:auto}.fxe .row{gap:6px}.fxe .btn{padding-inline:14px}
.fxc{display:flex;flex-wrap:wrap;gap:6px}.fxc button{min-height:44px;min-width:44px;padding:0 12px;border:1px solid var(--violet-ink);border-radius:3px;background:none;color:var(--ink);font:600 15px var(--sans);cursor:pointer}.fxc button[aria-pressed=true]{background:var(--violet);color:#fff}`;

function Editor({ field, label, start, input, close, send, busy, error }: { field: string; label: string; start: string; input: "date" | "text" | "number"; close: () => void; send: (v: string) => void; busy: boolean; error: string }) {
  const [v, setV] = useState(field === "school" ? schoolById(start)?.name ?? "" : start), box = useRef<HTMLSpanElement>(null), name = "Correct: " + label;
  useEffect(() => { const el = box.current?.querySelector<HTMLElement>("input,textarea,button"); el?.focus(); if (el instanceof HTMLInputElement && el.type === "text") el.select(); }, []);
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (!busy) send(v); } };
  const many = v ? v.split(",") : [], year = new Date().getFullYear(), rest = new Date().toISOString().slice(4, 10).replace("-02-29", "-02-28");
  return <span className="fxe" ref={box} role="group" aria-label={name} onKeyDown={key}>
    {field === "levels" ? <span className="fxc">{levelOrder.map((l) => <button key={l} type="button" aria-pressed={many.includes(l)} onClick={() => setV(levelOrder.filter((x) => (x === l) !== many.includes(x)).join(","))}>{+l ? l + "th" : l === "grad" ? "Grad school" : "College"}</button>)}</span>
      : field === "overseas" ? <span className="fxc">{Object.entries(overseasText).map(([k, t]) => <button key={k} type="button" aria-pressed={v === k} onClick={() => setV(k)}>{t}</button>)}</span>
      : field === "school" ? <SchoolInput id="fix-school" value={v} onChange={setV} />
      : input === "date" ? <input type="date" aria-label={name} value={v} min={year - 2 + rest} max={year + 2 + rest} onChange={(e) => setV(e.target.value)} />
      : field === "who" ? <textarea aria-label={name} rows={3} maxLength={300} value={v} onChange={(e) => setV(e.target.value)} />
      : <input type="text" inputMode={input === "number" ? "numeric" : undefined} aria-label={name} maxLength={300} value={v} onChange={(e) => setV(e.target.value)} />}
    {error && <span className="fxn" role="alert"><span className="bad">{error}</span></span>}
    <span className="row"><button type="button" className="btn tiny main" disabled={busy} onClick={() => send(v)}>Send</button><button type="button" className="btn tiny" onClick={close}>Cancel</button></span></span>;
}

/** Wraps a shown fact. Tap it to say it is wrong and give the right value. */
export function Fixable({ kind, id, field, value, label, input, children }: { kind: FixKind; id: string; field: string; value: string | null; label: string; input?: "date" | "text" | "number"; children: ReactNode }) {
  const { api, me, tick } = useApp(), { act, busy, error } = useAct(), [[fixes, changes]] = useLoad<Loaded>((a) => load(a, tick), none);
  const [open, setOpen] = useState<"" | "edit" | "join">(""), [stop, setStop] = useState(""), fact = useRef<HTMLButtonElement>(null), was = useRef("");
  useEffect(() => { if (was.current === "edit" && !open) fact.current?.focus(); was.current = open; }, [open]);
  const about = fixes.filter((f) => f.kind === kind && f.id === id && f.field === field).sort((a, b) => +b.mine - +a.mine || b.votes - a.votes), f = about[0];
  const last = changes.find((c) => c.kind === kind && c.target === id && c.field === field), fresh = last && !last.undone && last.after === value && Date.now() - +new Date(last.at) < 7 * 864e5 ? last : null;
  const can = me?.verified === "verified", ask = () => (can ? (setStop(""), setOpen("edit")) : setOpen(open ? "" : "join"));
  const send = (raw: string) => {
    let v: string; try { v = normalise(field, raw); } catch (e) { setStop((e as Error).message); return; }
    if (v === value && !f?.mine) { setOpen(""); return; } // nothing was changed
    setStop(""); act(async () => { await api.suggest(kind, id, field, v); setOpen(""); });
  };
  const block = field === "levels" || field === "overseas", as = f && show(field, f.value, value);
  return <span className="fxw"><style href="fixable" precedence="default">{css}</style>
    {open === "edit" ? <Editor field={field} label={label} start={(f?.mine ? f.value : value) ?? ""} input={input ?? (field === "deadline" ? "date" : field === "year" || field === "place" ? "number" : "text")} close={() => setOpen("")} send={send} busy={busy} error={stop || error} />
      : <button ref={fact} type="button" className={"fx" + (block ? " b" : "") + (f || open ? " open" : "")} onClick={ask} onKeyDown={(e) => { if (e.key === "Escape") setOpen(""); }}>{children}<span className="fxs">. Fix: {label}</span></button>}
    <span aria-live="polite">{open === "join" && !can && <span className="fxn">{me ? me.verified === "pending" ? "You can fix this once you’re verified." : <>Verified members can fix this. <Link href="/account/verify">Get verified</Link></> : <>Verified members can fix this. <Link href="/join">Join</Link></>}</span>}
      {f && open !== "edit" && <span className="fxn">{f.state === "review" ? <>A moderator is checking {as}.</> : !f.votes ? <>You said {as}. It counts once you’ve been verified for a week.</> : <>{f.votes} of {f.need} say {as}{f.mine ? ", you too" : ""}</>}
        {" "}{f.mine ? value !== null && <button type="button" disabled={busy} onClick={() => send(value)}>Undo</button> : f.state === "open" && <button type="button" disabled={busy} onClick={() => (can ? send(f.value) : setOpen("join"))}>I agree<span className="fxs"> it’s {as}</span></button>}</span>}
      {!f && fresh && open !== "edit" && <span className="fxn">Updated from {show(field, fresh.before, value)} by {byWhom(fresh)}</span>}
      {error && open !== "edit" && <span className="fxn"><span className="bad">{error}</span></span>}</span></span>;
}
