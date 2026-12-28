// Does an application form accept a military address? Used by the paste box, the nightly bot and the bookmark.
const CODES = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
const NAMES = "alabama,alaska,arizona,arkansas,california,colorado,connecticut,delaware,florida,georgia,hawaii,idaho,illinois,indiana,iowa,kansas,kentucky,louisiana,maine,maryland,massachusetts,michigan,minnesota,mississippi,missouri,montana,nebraska,nevada,new hampshire,new jersey,new mexico,new york,north carolina,north dakota,ohio,oklahoma,oregon,pennsylvania,rhode island,south carolina,south dakota,tennessee,texas,utah,vermont,virginia,washington,west virginia,wisconsin,wyoming".split(",");
const MIL = { AA: /\bAA\b|armed forces (the )?americas/i, AE: /\bAE\b|armed forces (europe|africa|canada|middle east)/i, AP: /\bAP\b|armed forces (the )?pacific/i } as const;
export type Mil = keyof typeof MIL;
export type FormResult = { stateLists: number; missing: Mil[]; phrases: string[]; verdict: "ok" | "blocked" | "wording" | "nothing" };

const text = (h: string) => h.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const isState = (o: string) => { const t = text(o); return CODES.includes(t.toUpperCase()) || NAMES.includes(t.toLowerCase()) || CODES.some((c) => new RegExp(`(^${c}\\b\\s*[-–:]|\\(${c}\\)$)`).test(t)); };

const PHRASES = [
  /[^.;]{0,80}\b(?:fifty|50)\s*(?:\(\s*50\s*\)\s*)?(?:United\s+States|U\.?S\.?\s+states|states)\b[^.;]{0,100}/gi,
  /[^.;]{0,80}\b(?:contiguous|continental)\s+(?:United\s+States|U\.?S\.?|states)[^.;]{0,100}/gi,
  /[^.;]{0,80}\bmust\s+(?:currently\s+)?(?:live|reside)\s+in\s+(?:the\s+)?(?:United\s+States|U\.?S\.?)[^.;]{0,100}/gi,
];
const COVERS = /\b(APO|FPO|DPO|DoDEA|DoWEA|DoDDS|overseas\s+(?:military|bases?|schools?)|military\s+(?:bases?|installations?|depend\w+|address\w*)|armed forces bases?|active[- ]duty)\b/i;

export function checkForm(input: string): FormResult {
  const html = input.slice(0, 3e6);
  let lists = [...html.matchAll(/<select\b[\s\S]*?<\/select>/gi)].map((m) => [...m[0].matchAll(/<option\b[^>]*>([\s\S]*?)(?=<\/?option|<\/select|<\/optgroup)/gi)].map((o) => text(o[1])));
  // Pasted straight from a drop-down: one option per line.
  if (!/<select/i.test(html)) lists = [html.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)];
  lists = lists.filter((l) => l.filter(isState).length >= 40);
  const missing = (Object.keys(MIL) as Mil[]).filter((k) => lists.some((l) => !l.some((o) => MIL[k].test(o))));
  const body = text(html.replace(/<(script|style|select)\b[\s\S]*?<\/\1>/gi, " "));
  const phrases = [...new Set(PHRASES.flatMap((p) => [...body.matchAll(p)].map((m) => m[0].trim())))].filter((p) => !COVERS.test(p)).slice(0, 5);
  return { stateLists: lists.length, missing, phrases, verdict: missing.length ? "blocked" : phrases.length ? "wording" : lists.length ? "ok" : "nothing" };
}

/** A bookmark that checks the page the member is looking at, including pages behind their own sign-in. It only reads, and sends nothing. */
export const bookmarklet = (site: string) => "javascript:" + encodeURIComponent(`(()=>{const C=${JSON.stringify(CODES.slice(0, 50))};let n=0,x=new Set();
for(const s of document.querySelectorAll('select')){const o=[...s.options].map(e=>[e.text.trim(),e.value.trim().toUpperCase()]);
if(C.filter(c=>o.some(e=>e[1]===c||e[0].toUpperCase()===c||e[1].endsWith('-'+c))).length<40&&!(o.some(e=>/^alabama/i.test(e[0]))&&o.some(e=>/^wyoming/i.test(e[0]))))continue;n++;
for(const [k,r] of [['AA',/armed forces (the )?americas/i],['AE',/armed forces (europe|africa|canada|middle)/i],['AP',/armed forces (the )?pacific/i]])if(!o.some(e=>e[1]===k||new RegExp('\\\\b'+k+'\\\\b').test(e[0])||r.test(e[0])))x.add(k)}
if(!n)return alert('No state list found on this page. Open the page of the form that asks for an address, then try again.');
if(!x.size)return alert('This form accepts military addresses (AA, AE and AP).');
if(confirm('This form is missing '+[...x].join(', ')+'. Report it?'))open(${JSON.stringify(site)}+'/scholarships/report?url='+encodeURIComponent(location.origin+location.pathname)+'&name='+encodeURIComponent(document.title.slice(0,90))+'&missing='+[...x])})()`);
