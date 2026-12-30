"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@/lib/nav";
import { useAct, useApp, useLoad } from "@/lib/store";
import { Fixable } from "@/components/Fix";
import { Gate, today } from "@/components/ui";
import { schoolById, schoolFromText, schools } from "@/data/schools";
import type { Division, Series } from "@/lib/archive-types";
import { activities, activityOf, checkFile, checkRow, claimants, cleanEvent, comparable, compKey, compName, couldBe, holder, isShared, lowName, memberWins, namedFrom, ordinal, parseTable, recordBook, ruleFor, schoolName, schoolTitles, seriesName, type ArchiveRow, type Draft, type Problem, type Row, type Titles } from "@/lib/archive";

const none: ArchiveRow[] = [];
/** Every place a result is shown starts here, so they all see the same list. */
export const useResults = () => useLoad((a) => a.results() as Promise<ArchiveRow[]>, none);
const css = `.quiet{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;border:0;background:none;color:var(--violet-ink);font:600 15px var(--sans);text-decoration:underline;text-underline-offset:3px;cursor:pointer}.quiet:disabled{opacity:.55}
.honors h3{margin:0 0 6px}.honors section{margin-bottom:36px}.tcs{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px;margin:12px 0 8px}.tc{border:1.5px solid var(--violet-ink);border-radius:4px;overflow:hidden;background:var(--paper)}.tc header{background:var(--violet);color:#fff;padding:10px 14px 9px}.tc header b{display:block;font:700 18px/1.2 var(--slab)}.tc header span{display:block;font-size:14px;color:#e4d8f6}.tc header span:empty{display:none}.tc>div{display:flex;flex-wrap:wrap;gap:0 4px;padding:4px 8px}.tc a{display:inline-flex;align-items:center;gap:4px;min-height:44px;padding:0 6px;font:700 17px var(--slab)}.tc a small{font:400 13px var(--sans);color:var(--soft)}.tc p{margin:0;padding:12px 14px;font-weight:600}
.book{overflow-x:clip;border-top:2px solid var(--violet-ink)}.rec{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,.9fr) minmax(0,2fr);gap:2px 16px;align-items:baseline;padding:9px 0;border-bottom:1px solid var(--line)}.rec strong{font:700 20px var(--slab)}.rec>div>div{display:flex;flex-wrap:wrap;align-items:center;gap:2px 12px}
.addrec{display:grid;grid-template-columns:1.4fr .8fr 1.2fr .7fr 1.5fr auto;gap:8px;align-items:end;padding:16px 0 4px}.addrec label{font-size:14px;margin:0 0 3px}
.wins{overflow-x:clip}.wins li{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 14px;padding:10px 0;border-top:1px solid var(--line)}.wins b{font:700 17px var(--slab)}
.sheet{width:min(860px,100vw);max-width:none;height:100dvh;max-height:none;margin:0 0 0 auto;padding:20px clamp(16px,3vw,32px) 40px;border:0;background:var(--paper);color:var(--ink);overflow:auto}.sheet::backdrop{background:#160f20a6}.sheet header{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}.sheet h2{margin:0}
.which{display:grid;grid-template-columns:1fr 1.4fr .7fr;gap:12px}.drop-in{border:2px dashed var(--soft);border-radius:3px;padding:10px}.drop-in.over{border-color:var(--violet-ink);background:var(--wash)}.drop-in textarea{border:0;min-height:88px;padding:4px}
.grid-in{overflow-x:auto;margin:16px 0 8px}.grid-in table{border-collapse:collapse;min-width:720px;width:100%}.grid-in th{text-align:left;font-size:14px;padding:4px 6px 4px 0}.grid-in td{padding:0 6px 6px 0;vertical-align:top}.grid-in td input:not([type=checkbox]),.grid-in td select{min-height:44px;padding:8px}.grid-in [data-p=look]{border:2px solid var(--sun);outline:1px solid var(--ink);outline-offset:0}.grid-in [aria-invalid=true]{border:2px solid var(--bad)}.grid-in small{display:block;font-size:13px;line-height:1.35;margin-top:2px}
@media(max-width:760px){.rec{grid-template-columns:minmax(0,1fr) auto}.rec>div:last-child{grid-column:1/-1}.addrec{grid-template-columns:1fr 1fr}.addrec>:first-child,.addrec .src,.addrec .btn{grid-column:1/-1}.which{grid-template-columns:1fr 1fr}.which>:nth-child(2){grid-column:1/-1;order:3}}`;
export const RecordStyle = () => <style href="usmsaa-records" precedence="default">{css}</style>;

/** A mark or year anyone can correct. */
export function Fact({ r, field, children }: { r: ArchiveRow; field: "mark" | "year"; children?: ReactNode }) {
  const v = r[field] == null ? null : String(r[field]); if (v === null) return null;
  return <Fixable kind="result" id={r.id} field={field} value={v} label={`${field === "mark" ? "Mark" : "Year"} for ${[r.event, compName(r)].filter(Boolean).join(", ")}`} input={field === "year" ? "number" : "text"}>{children ?? v}</Fixable>;
}
/** Who did it: a link once they've claimed it, plain text when the paper named them, nothing while they could be under 18. */
export function Who({ r }: { r: ArchiveRow }) {
  const people = claimants(r), name = holder(r, today());
  if (people.length && !isShared(r)) return <Link href={"/members/" + people[0].slug}>{name ?? people[0].name}</Link>;
  return <>{r.kind !== "team" && name}{people.map((p, i) => <span key={p.slug}>{i || (r.kind !== "team" && name) ? ", " : ""}<Link href={"/members/" + p.slug}>{p.name}</Link></span>)}</>;
}
/** "That's me", offered only on results the signed-in person could have had a part in. */
export function ClaimIt({ r }: { r: ArchiveRow }) {
  const { api, me } = useApp(), { act, busy, error } = useAct();
  if (me?.verified !== "verified") return null;
  if (r.mine) return <span className="small">{r.claim_state === "pending" ? "Yours, once a moderator has looked" : "Yours"} <button className="quiet" disabled={busy} onClick={() => act(() => api.unclaim(r.id))}>Undo</button></span>;
  if (!couldBe(me, r)) return null;
  return <><button className="quiet" disabled={busy} aria-label={`${r.kind === "team" ? "I was on this team" : "That's me"}: ${[r.event, compName(r)].filter(Boolean).join(", ")}`} onClick={() => act(async () => { await api.claim(r.id); })}>{r.kind === "team" ? "I was on this team" : "That’s me"}</button>{error && <span className="small" role="alert">{error}</span>}</>;
}

/** Everything one school has won and its record book, from the archive. */
export function SchoolHonors({ school }: { school: string }) {
  const [rows, loaded] = useResults(), s = schoolById(school), [add, setAdd] = useState(false);
  const titles = useMemo(() => schoolTitles(rows, school), [rows, school]), book = useMemo(() => recordBook(rows, school), [rows, school]);
  if (!s || !loaded || (!titles.length && !book.length && s.level !== "high" && s.level !== "unit")) return null;
  const many = new Set(titles.map((t) => t.series)).size > 1, groups = [...new Set(book.map((b) => b.activity))];
  return <div className="honors"><RecordStyle />
    <section><h3>Far East and Euros titles</h3><div className="tcs">{titles.map((t) => <TitleCards key={t.series + t.activity} t={t} many={many} />)}</div>{!titles.length && <p>None recorded for {s.short} yet.</p>}
      <button className="quiet" onClick={() => setAdd(true)}>Add results for {s.short}</button></section>
    <section><h3>Record book</h3>{groups.map((g) => <div key={g}>{groups.length > 1 && <h4 style={{ margin: "14px 0 6px" }}>{activityOf(g).name}</h4>}<div className="book">{book.filter((b) => b.activity === g).map((b) => <div className="rec" key={b.event}><div>{b.event}</div><strong><Fact r={b.holders[0]} field="mark" /></strong><div>{b.holders.map((r) => <div key={r.id}><span><Who r={r} />{(holder(r, today()) || claimants(r).length > 0) && ", "}<Fact r={r} field="year" /></span><ClaimIt r={r} /></div>)}</div></div>)}</div></div>)}
      {!book.length && <p>No marks yet. The first one you add starts the book.</p>}<AddRecord school={school} rows={rows} /></section>
    <AddResults open={add} close={() => setAdd(false)} start={{ school: s.short }} rows={rows} /></div>;
}
/** One card for each team: Girls basketball, then every year they won it. */
function TitleCards({ t, many }: { t: Titles; many: boolean }) {
  const teams = [...new Set(t.titles.map((x) => x.event ?? ""))].sort(), name = (e: string) => (e ? e.charAt(0).toUpperCase() + e.slice(1).toLowerCase() + " " + lowName(t.activity) : activityOf(t.activity).name);
  return <>{teams.map((e) => { const l = t.titles.filter((x) => (x.event ?? "") === e), divs = [...new Set(l.map((x) => x.division ?? ""))], one = divs.length === 1; return <article className="tc" key={e}><header><b>{name(e)}</b><span>{[many && seriesName[t.series], one && divs[0] && `Division ${divs[0]}`].filter(Boolean).join(", ")}</span></header>
      <div>{l.map((x) => <Link key={x.id} href={"/archive/" + compKey(x)} aria-label={`${x.year}, ${name(e)}${x.division ? ", Division " + x.division : ""}`}>{x.year}{!one && x.division && <small>D{x.division}</small>}</Link>)}</div></article>; })}
    {!!t.golds && <article className="tc"><header><b>{activityOf(t.activity).name}</b><span>{many ? seriesName[t.series] + ", individual" : "Individual"}</span></header><p>{t.golds} first {t.golds === 1 ? "place" : "places"}</p></article>}</>;
}
const eventList = activities.flatMap((a) => (a.id === "swimming" ? ["100 m freestyle", "50 m freestyle"] : a.events.map((e) => e.name)).flatMap((e) => [`Boys ${e}`, `Girls ${e}`])).filter((e, i, l) => l.indexOf(e) === i);
/** The record book's last line is always blank. Fill it in and it's sent. */
function AddRecord({ school, rows }: { school: string; rows: ArchiveRow[] }) {
  const { api, me } = useApp(), { act, busy, note } = useAct(), blank = { event: "", mark: "", name: "", year: "", src: "" }, [v, set] = useState(blank), up = (k: keyof typeof blank) => (e: { target: { value: string } }) => set({ ...v, [k]: e.target.value });
  if (me?.verified !== "verified") return <p className="small" style={{ margin: "12px 0 0" }}><Link href={me ? "/account/verify" : "/join"}>{me ? "Get verified" : "Join"}</Link> to add a record or claim yours.</p>;
  const act1 = activities.find((a) => ruleFor(a.id, cleanEvent(v.event, a.id))), row: Row = { series: null, activity: act1?.id ?? "track", year: +v.year, kind: isShared({ kind: "individual", event: v.event }) && !v.name ? "team" : "individual", event: act1 ? cleanEvent(v.event, act1.id) : v.event, school, name: v.name || null, mark: v.mark, src: v.src };
  const full = v.event && v.mark && v.year && v.src, wrong = full ? checkRow(row, rows, today()) : [], stop = wrong.some((p) => p.stop) || !act1;
  const best = act1 && recordBook(rows, school).find((b) => b.event === row.event), mine = comparable(row), beats = best && mine !== null && mine > comparable(best.holders[0])!;
  return <><form className="addrec" onSubmit={(e) => { e.preventDefault(); act(async () => { const r = await api.addResults([row]); if (r.problems.length) throw new Error(r.problems[0].replace(/^Row 1: (.)/, (_, c) => c.toUpperCase())); set(blank); return r.added ? "Added." : "Sent. It shows once another member sends the same mark or a moderator checks it."; }); }}>
    <div><label htmlFor="ar-e">Event</label><input id="ar-e" list="ar-events" required value={v.event} onChange={up("event")} placeholder="Girls 1600 m" /></div><div><label htmlFor="ar-m">Mark</label><input id="ar-m" required value={v.mark} onChange={up("mark")} placeholder="5:42.90" /></div><div><label htmlFor="ar-n">Name</label><input id="ar-n" value={v.name} onChange={up("name")} /></div><div><label htmlFor="ar-y">Year</label><input id="ar-y" required inputMode="numeric" maxLength={4} value={v.year} onChange={up("year")} /></div><div className="src"><label htmlFor="ar-s">Source</label><input id="ar-s" required value={v.src} onChange={up("src")} placeholder="Link, or yearbook page" /></div><button className="btn tiny" disabled={busy || (!!full && stop)}>Add</button>
    <datalist id="ar-events">{eventList.map((e) => <option key={e} value={e} />)}</datalist></form>
    {!!full && (wrong.length > 0 || !act1) ? <p className="small" role="status">{!act1 ? "Pick an event from the list." : wrong.map((p) => p.text).join(". ") + "."}</p> : beats ? <p className="small" role="status">Beats {best.holders[0].mark} from {best.holders[0].year}.</p> : null}
    {v.name && namedFrom(+v.year || 0) > new Date().getFullYear() && v.year.length === 4 && <p className="small">Their name stays hidden until {namedFrom(+v.year)}, unless they’re 18 and claim it.</p>}{note}</>;
}

/** Wins a member has claimed, for their profile. */
export function MemberHonors({ slug }: { slug: string }) {
  const [rows] = useResults(), wins = useMemo(() => memberWins(rows, slug), [rows, slug]);
  if (!wins.length) return null;
  return <section className="honors"><RecordStyle /><h3>Wins</h3><ul className="wins">{wins.map((r) => <li key={r.id}><b>{r.place ? ordinal(r.place) : r.event ?? "Award"}</b><span>{r.place && r.event ? r.event + ", " : ""}{r.series ? <Link href={"/archive/" + compKey(r)}>{seriesName[r.series]} {lowName(r.activity)}</Link> : activityOf(r.activity).name}{r.division ? ` Division ${r.division}` : ""}, <Fact r={r} field="year" /></span>{r.mark && <span><Fact r={r} field="mark" /></span>}<span className="small">{schoolName(r)}</span><ClaimIt r={r} /></li>)}</ul></section>;
}

// Adding results -----------------------------------------------------------------------------------
type Line = { key: number; event: string; place: string; school: string; name: string; mark: string; division: string; year: string; award: boolean; note: string | null; series?: Series; activity?: string; src?: string };
let keys = 0;
const line = (d: Partial<Draft> = {}, school = ""): Line => ({ key: ++keys, event: d.event ?? "", place: d.place ? String(d.place) : "", school: d.school || d.school_text ? schoolName({ school: d.school ?? null, school_text: d.school_text }) : school, name: d.name ?? "", mark: d.mark ?? "", division: d.division ?? "", year: d.year ? String(d.year) : "", award: d.kind === "award", note: d.note ?? null, series: d.series ?? undefined, activity: d.activity, src: d.src });
const cols = [["event", "Event", 170], ["place", "Place", 66], ["school", "School", 170], ["name", "Name", 160], ["mark", "Mark", 96]] as const;
/** A sheet from the right: paste, drop or type results, fix anything marked, send. What you typed is still there if you close it. */
export function AddResults({ open, close, start, rows }: { open: boolean; close: () => void; start: { series?: Series; activity?: string; year?: number; school?: string }; rows: ArchiveRow[] }) {
  const { api, me } = useApp(), { act, busy, note } = useAct(), box = useRef<HTMLDialogElement>(null), now = new Date().getFullYear();
  const [series, setSeries] = useState<Series | "">(start.series ?? "far-east"), [activity, setActivity] = useState(start.activity ?? "track"), [year, setYear] = useState(String(start.year ?? now)), [src, setSrc] = useState(""), [text, setText] = useState(""), [list, setList] = useState<Line[]>([]), [gone, setGone] = useState<{ at: number; l: Line } | null>(null), [file, setFile] = useState<File | null>(null), [over, setOver] = useState(false), [say, setSay] = useState(""), [turned, setTurned] = useState<string[]>([]);
  useEffect(() => { const d = box.current; if (open && d && !d.open) d.showModal(); if (!open && d?.open) d.close(); }, [open]);
  useEffect(() => { if (open && !list.length) { if (start.series) setSeries(start.series); if (start.activity) setActivity(start.activity); if (start.year) setYear(String(start.year)); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, start.series, start.activity, start.year]);
  const read = (t: string) => { const got = parseTable(t); if (!got.length) { setText(t); setSay("Couldn’t find results in that. Try lines like “1. Kinnick 98”, or a table with a header row."); return; } setText(""); setSay(""); setList((l) => [...l, ...got.map((d) => line(d, start.school))].slice(0, 500)); };
  const take = async (f?: File) => { if (!f) return; setSay(""); if (/\.(csv|tsv|txt)$/i.test(f.name) || /^text\//.test(f.type)) { read(await f.text()); if (!src) setSrc(f.name); return; } try { checkFile(f); setFile(f); if (!src) setSrc(f.name); } catch (e) { setSay((e as Error).message); } };
  const toRow = (l: Line): Row => { const act = l.activity ?? activity, s = schoolFromText(l.school), ser = l.series ?? (series || null); return { series: ser, activity: act, year: +(l.year || year), kind: l.award ? "award" : l.name || ruleFor(act, l.event) || /\d lb$|heavyweight|singles/i.test(cleanEvent(l.event, act)) ? "individual" : "team", division: (l.division || null) as Division | null, event: l.event || null, place: l.place ? +l.place : null, school: s?.id ?? null, school_text: s ? null : l.school || null, name: l.name || null, mark: l.mark || null, note: l.note, src: l.src || src }; };
  const made = useMemo(() => list.map(toRow), [list, series, activity, year, src]), found = useMemo(() => made.map((r) => checkRow(r, rows, today())), [made, rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const bad = found.filter((p) => p.some((x) => x.stop && x.field !== "src")).length, needSrc = list.length > 0 && found.some((p) => p.some((x) => x.field === "src")), years = list.some((l) => l.year), set = (i: number, k: keyof Line, v: string | boolean) => setList((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const hidden = made.find((r) => r.name && namedFrom(r.year) > now);
  const cell = (l: Line, i: number, k: "event" | "place" | "school" | "name" | "mark" | "year", label: string) => { const p: Problem | undefined = found[i].find((x) => x.field === k) ?? (k === "event" ? found[i].find((x) => x.field === "activity") : undefined), id = `c-${l.key}-${k}`; return <><input aria-label={`${label}, row ${i + 1}`} value={l[k]} list={k === "school" ? "ar-schools" : undefined} inputMode={k === "place" || k === "year" ? "numeric" : undefined} aria-invalid={!!p?.stop} data-p={p && !p.stop ? "look" : undefined} aria-describedby={p ? id : undefined} onChange={(e) => set(i, k, e.target.value)} />{p && <small id={id} style={p.stop ? { color: "var(--bad)" } : undefined}>{p.text}</small>}</>; };
  const send = () => act(async () => { const r = await api.addResults(made, file ?? undefined); setList([]); setFile(null); setGone(null); setTurned(r.problems); const n = r.review - (file ? 1 : 0); return [r.added && `${r.added} added.`, n > 0 && `${n} sent. Each shows once another member sends the same thing or a moderator checks it.`, file && "A moderator will read your file.", !r.added && !r.review && "Nothing was added."].filter(Boolean).join(" "); });
  return <dialog ref={box} className="sheet" aria-labelledby="ar-h" onClose={close}><RecordStyle /><header><h2 id="ar-h">Add results</h2><button className="btn tiny" onClick={close}>Close</button></header>
    {me?.verified !== "verified" ? <Gate what="Adding results" /> : <>
      <div className="which"><div className="field"><label htmlFor="ar-se">Tournament</label><select id="ar-se" value={series} onChange={(e) => setSeries(e.target.value as Series | "")}><option value="far-east">Far East</option><option value="euros">Euros</option><option value="">Neither, a school record</option></select></div>
        <div className="field"><label htmlFor="ar-ac">Activity</label><select id="ar-ac" value={activity} onChange={(e) => setActivity(e.target.value)}>{activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <div className="field"><label htmlFor="ar-yr">Year</label><input id="ar-yr" inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value)} /></div></div>
      <div className={"drop-in" + (over ? " over" : "")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void take(f); else read(e.dataTransfer.getData("text")); }}>
        <textarea aria-label="Paste results" value={text} placeholder={"Paste a table, or lines like\n1. E.J. King 98\n120: Name, E.J. King, def. Name, Zama, 5-2"} onChange={(e) => setText(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData("text"); if (t && !text) { e.preventDefault(); read(t); } }} />
        <div className="row">{text.trim() && <button className="btn tiny" onClick={() => read(text)}>Read these lines</button>}<label className="btn tiny" style={{ margin: 0 }}>{file ? file.name : "Choose a file"}<input type="file" accept=".csv,.tsv,.txt,.pdf,.jpg,.jpeg,.png" style={{ position: "absolute", width: 1, height: 1, minHeight: 0, padding: 0, opacity: 0 }} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} /></label>{file ? <button className="quiet" onClick={() => setFile(null)}>Remove</button> : <span className="small">CSV, text, PDF or a photo</span>}</div></div>
      {say && <p className="small" role="status" style={{ marginTop: 8 }}>{say}</p>}
      {!!list.length && <div className="grid-in"><table><thead><tr>{years && <th style={{ width: 76 }}>Year</th>}{cols.map(([k, t, w]) => <th key={k} style={{ width: w }}>{t}</th>)}<th style={{ width: 96 }}>Division</th><th style={{ width: 44 }}>Award</th><th style={{ width: 44 }}><span className="small">Remove</span></th></tr></thead><tbody>{list.map((l, i) => <tr key={l.key}>{years && <td>{cell(l, i, "year", "Year")}</td>}{cols.map(([k, t]) => <td key={k}>{cell(l, i, k, t)}</td>)}
        <td><select aria-label={`Division, row ${i + 1}`} value={l.division} onChange={(e) => set(i, "division", e.target.value)}><option value="">None</option><option>I</option><option>II</option><option>III</option></select></td><td><label style={{ display: "grid", placeItems: "center", width: 44, height: 44, margin: 0 }}><input type="checkbox" aria-label={`Award, row ${i + 1}`} checked={l.award} onChange={(e) => set(i, "award", e.target.checked)} /></label></td>
        <td><button className="ico" aria-label={`Remove row ${i + 1}`} onClick={() => { setGone({ at: i, l }); setList(list.filter((x) => x !== l)); }}>×</button></td></tr>)}</tbody></table></div>}
      <datalist id="ar-schools">{schools.filter((s) => s.level === "high" || s.level === "unit").map((s) => <option key={s.id} value={s.short} />)}</datalist>
      <div className="row"><button className="quiet" onClick={() => setList([...list, line({}, start.school)])}>Add a row by hand</button>{gone && <span className="small">Row removed. <button className="quiet" onClick={() => { setList([...list.slice(0, gone.at), gone.l, ...list.slice(gone.at)]); setGone(null); }}>Undo</button></span>}</div>
      {hidden && <p className="small">Names from {hidden.year} stay hidden until {namedFrom(hidden.year)}, unless the person is 18 and claims the win.</p>}
      {(!!list.length || file) && <div className="field" style={{ marginTop: 14 }}><label htmlFor="ar-src">Where is this from?</label><input id="ar-src" value={src} maxLength={500} aria-invalid={needSrc} onChange={(e) => setSrc(e.target.value)} placeholder="Link, or yearbook and page" /></div>}
      {(!!list.length || file) && <div className="row"><button className="btn main" disabled={busy || bad > 0 || needSrc} onClick={send}>{list.length ? `Send ${list.length} ${list.length === 1 ? "row" : "rows"}` : "Send the file"}</button>{bad > 0 ? <span className="small">{bad} {bad === 1 ? "row needs" : "rows need"} fixing or removing.</span> : needSrc ? <span className="small">Say where it’s from first.</span> : null}</div>}
      {note}{!!turned.length && <ul className="small">{turned.map((t) => <li key={t}>{t}</li>)}</ul>}</>}</dialog>;
}
