{
  const C = window.AOSHS, S = window.SCHOOLS, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), plain = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const long = { ES: "Elementary", MS: "Middle", HS: "High", JHS: "Junior High", IS: "Intermediate", PS: "Primary", MHS: "Middle High", AS: "American School" };
  const say = (n) => n.replace(/\b(JHS|MHS|ES|MS|HS|IS|PS|AS)\b/g, (m) => long[m]).replace(/\b(Elementary|Middle|Junior High|High)\/(?=\w)/g, "$1 and ");
  const FILES = "https://s3.us-east-2.amazonaws.com/aoshsweb/yearbooks/";
  const rows = S.map(([id, full, city, code, books, [opened, closed], ours]) => { const m = full.match(/^(.*?),?\s*\(((?:['’]\d\d|encompassing|formerly|aka|a\.k\.a\.|originally|now|then|currently).*)\)(.*)$/), name = say((m ? m[1] + m[3] : full).trim()); return { id, name, aka: m ? say(m[2]) : "", city, code, opened, closed, ours, books: books.map(([year, f]) => ({ year, url: /^http/.test(f) ? f : FILES + f, note: /elem/.test(f) && !/hs|ms|high/.test(f) ? "elementary" : "" })), high: /\bHS\b|MHS|\/HS|High\b/.test(full.replace(/\(.*?\)/g, "")) || /K-12/.test(full), find: plain(`${full} ${name} ${city} ${C.places[code]}`) }; });
  const byId = new Map(rows.map((r) => [r.id, r])), isYear = (w) => /^(19|20)\d\d$/.test(w), ask = (q) => { const w = plain(q).split(" ").filter(Boolean); return { words: w.filter((x) => !isYear(x)), year: +w.find(isYear) || 0 }; };
  // A year in the search keeps only the schools that have that year's book.
  const hits = (q) => { const { words, year } = ask(q); return rows.filter((r) => words.every((x) => r.find.includes(x)) && (!year || r.books.some((b) => b.year === year))).sort((a, b) => b.high - a.high || b.books.length - a.books.length); };
  const href = (id) => (C.single ? "" : "school.html") + "#s-" + id, where = (r) => [r.city, r.code === "us/zz" ? "" : C.places[r.code].replace(/ and .*/, "")].filter(Boolean).join(", "), open = (r) => (!r.opened ? "" : r.closed ? `${r.opened} to ${r.closed === 9999 ? "now" : r.closed}` : `Opened ${r.opened}`);
  const alumni = (k) => C.alumni && k && (/\/artifact\//.test(C.alumni) ? `${C.alumni}#schools-${k}` : `${C.alumni.replace(/\/$/, "")}/schools/${k}`);
  const spines = (r, year) => { const tens = [...new Set(r.books.map((b) => Math.floor(b.year / 10) * 10))]; return `<div class="tens">${tens.map((d) => `<div><b>${d}s</b><span>${r.books.filter((b) => Math.floor(b.year / 10) * 10 === d).map((b) => `<a href="${esc(b.url)}" target="_blank" rel="noopener"${b.year === year ? ' class="hit"' : ""} title="${b.year}${b.note && ", " + b.note}"><i class="vh">${String(b.year).slice(0, 2)}</i>${String(b.year).slice(2)}<i class="vh"> yearbook${b.note && ", " + b.note}, PDF</i></a>`).join("")}</span></div>`).join("")}</div>`; };

  // Menu
  const menu = $("#menu"), bar = $("#nav"), shut = () => { bar.classList.remove("open"); menu.setAttribute("aria-expanded", "false"); };
  menu.onclick = () => menu.setAttribute("aria-expanded", String(bar.classList.toggle("open"))); bar.addEventListener("click", (e) => e.target.closest("a") && shut()); addEventListener("keydown", (e) => { if (e.key === "Escape" && bar.classList.contains("open")) { shut(); menu.focus(); } });

  // Home: two shelves of real schools, and the search
  if ($("#shelves")) {
    const N = "#175fb8", D = "#07294f", R = "#bc2f2c", O = "#f18a00", W = "#e9eef4", K = "#4f8fdd";
    const put = (l) => `<div class="shelf">${l.map(([id, t, c, h, x = ""]) => { const r = byId.get(id), dark = c === O || c === W || c === K; return `<a href="${href(id)}" class="${x}" style="--c:${c};--h:${h}%;${dark ? "--t:#101820" : ""}"><b>${t}</b><small>’${String(r.books[0]?.year ?? "").slice(2)}</small><i class="vh">, first of ${r.books.length} yearbooks</i></a>`; }).join("")}</div>`;
    $("#shelves").innerHTML = put([[276, "Kaiserslautern", N, 92], [204, "Bitburg", W, 80], [199, "Berlin", R, 88, "wide"], [259, "Heidelberg", D, 95], [229, "Frankfurt", K, 84], [311, "Munich", O, 90], [381, "Wiesbaden", W, 86, "wide"], [321, "Nürnberg", N, 93], [60, "London Central", R, 89], [693, "Rota", D, 78, "lean"]]) + put([[532, "Kubasaki", D, 88], [508, "Yokota", O, 80], [521, "Kinnick", W, 90, "wide"], [892, "E.J. King", R, 92], [527, "Zama", N, 82], [582, "Seoul", K, 91], [643, "Wagner", W, 84], [654, "George Dewey", N, 94, "wide"], [616, "Balboa", D, 87], [782, "A.T. Mahan", R, 90, "lean"]]);
    const q = $("#q-home"), box = $("#q-home-list");
    const show = () => { const { year } = ask(q.value), h = q.value.trim().length > 1 ? hits(q.value).slice(0, 6) : null; box.hidden = !h; if (h) box.innerHTML = h.length ? h.map((r) => { const b = year && r.books.find((x) => x.year === year); return `<li><a href="${b ? esc(b.url) + '" target="_blank" rel="noopener' : href(r.id)}">${esc(r.name)}${b ? `, ${year} yearbook` : ""}<small>${esc(where(r))}</small></a></li>`; }).join("") : `<li><p>${year ? "No yearbook for that year. Try without it." : "Nothing by that name. Try the town or the base."}</p></li>`; };
    q.oninput = q.onfocus = show; q.onkeydown = (e) => { if (e.key === "Escape") box.hidden = true; if (e.key === "ArrowDown") { e.preventDefault(); $("a", box)?.focus(); } if (e.key === "Enter") $("a", box)?.click(); };
    box.onkeydown = (e) => { const l = $$("a", box), i = l.indexOf(document.activeElement); if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); (l[i + (e.key === "ArrowDown" ? 1 : -1)] ?? q).focus(); } if (e.key === "Escape") { q.focus(); box.hidden = true; } };
    box.onclick = () => { box.hidden = true; }; document.addEventListener("click", (e) => { if (!e.target.closest(".find")) box.hidden = true; });
  }

  // Yearbooks: every year is right there in the list
  if ($("#list")) {
    const q = $("#q"), place = $("#where"), hs = $("#hs"), out = $("#list"), more = $("#more"); let max = 25;
    place.insertAdjacentHTML("beforeend", Object.entries(C.places).sort((a, b) => (a[0] === "us/zz") - (b[0] === "us/zz") || a[1].localeCompare(b[1])).map(([k, t]) => `<option value="${k}">${t}</option>`).join(""));
    const order = [...rows].sort((a, b) => (a.code === "us/zz") - (b.code === "us/zz") || C.places[a.code].localeCompare(C.places[b.code]));
    const draw = () => {
      const typed = q.value.trim(), { year } = ask(typed), h = (typed ? hits(typed) : order).filter((r) => (typed || r.books.length) && (!place.value || r.code === place.value) && (!hs.checked || r.high)), groups = new Map(); for (const r of h.slice(0, max)) groups.set(r.code, [...(groups.get(r.code) ?? []), r]);
      $("#count").textContent = h.length ? `${h.length} school${h.length === 1 ? "" : "s"}${typed ? "" : " with yearbooks online"}` : "Nothing matches. Try the town or the base, or choose Everywhere."; more.hidden = h.length <= max;
      out.innerHTML = [...groups].map(([c, l]) => `<h2>${C.places[c]}</h2>${l.map((r) => `<article><div><h3><a href="${href(r.id)}">${esc(r.name)}</a></h3><p class="small">${esc([r.city, open(r)].filter(Boolean).join(". "))}</p></div>${r.books.length ? spines(r, year) : '<p class="small">No yearbooks online yet.</p>'}</article>`).join("")}`).join("");
    };
    const again = () => { max = 25; draw(); }; q.oninput = again; place.onchange = again; hs.onchange = again; more.onclick = () => { const k = $$("h3 a", out).length; max += 50; draw(); $$("h3 a", out)[k]?.focus(); };
    draw();
  }

  // One school
  const school = (id) => {
    const r = byId.get(id), el = $("#school"); if (!el) return; if (!r) { el.innerHTML = '<h1>That school isn’t on the list</h1><p>Look it up on the yearbooks page.</p>'; return; }
    const near = rows.filter((x) => x.city === r.city && x.code === r.code && x.id !== r.id && r.city), story = window.HISTORIES[id], a = alumni(r.ours);
    el.innerHTML = `<div class="top"><div><h1>${esc(r.name)}</h1><p class="lead">${esc([where(r), open(r)].filter(Boolean).join(". "))}</p></div>${a ? `<a class="btn main" href="${esc(a)}">See alumni from here</a>` : ""}</div><div class="big">${r.books.length ? spines(r) : "<p>No yearbooks online yet. If you have one, the archive would love to scan it.</p>"}</div><h2>History</h2>${story || `<p>${esc([r.opened ? `Opened in ${r.opened}${r.closed === 9999 ? " and still open" : r.closed ? ` and closed in ${r.closed}` : ""}.` : "", r.aka ? r.aka[0].toUpperCase() + r.aka.slice(1) + "." : ""].filter(Boolean).join(" "))}</p>${C.official ? "" : '<p class="moves">AOSHS’s full history of this school moves here when AOSHS says yes.</p>'}`}<h2>Photos, objects and stories</h2><p>${r.city ? `<a href="https://aoshs.pastperfectonline.com/search?search_criteria=${encodeURIComponent(r.city)}" target="_blank" rel="noopener">Search the collection for ${esc(r.city)}</a> or <a class="tell" href="${C.single ? "" : "collections.html"}#memories">` : `<a class="tell" href="${C.single ? "" : "collections.html"}#memories">`}${r.city ? "add your own story" : "Add your own story"}</a>.</p>${near.length ? `<h2>Also in ${esc(r.city)}</h2><div class="near">${near.map((x) => `<a href="${href(x.id)}">${esc(x.name)}</a>`).join("")}</div>` : ""}`;
    if (!C.single) document.title = `${r.name} | AOSHS`;
  };

  // Joining and giving
  const pay = $("#pay");
  if (pay) {
    const kinds = { join: ["Membership is $25 a year. Add more if you’d like.", [25, 50, 100]], gift: ["Any amount helps.", [25, 50, 100, 250]], memory: ["A page in memory of someone. More room for words from $100, and a photo and biography from $500.", [25, 100, 250, 500, 2000]], honor: ["A page in honor of a person, a class or an event. A photo and biography from $500.", [100, 250, 500, 2000]] }, amts = $(".amts", pay);
    const set = (k) => { $(`[value="${k}"]`, pay).checked = true; const [t, l] = kinds[k]; $("#pay-say").textContent = t; amts.innerHTML = l.map((a, i) => `<button type="button" aria-pressed="${!i}">$${a.toLocaleString("en-US")}</button>`).join("") + '<input id="p-other" type="text" inputmode="numeric" placeholder="Other" aria-label="Another amount in dollars">'; const page = k === "memory" || k === "honor"; $("#honoree").hidden = !page; $("#p-who").required = page; $("#p-year").checked = k === "join"; };
    pay.onchange = (e) => { if (e.target.name === "for") set(e.target.value); }; amts.onclick = (e) => { const b = e.target.closest("button"); if (b) { for (const x of $$("button", amts)) x.setAttribute("aria-pressed", String(x === b)); $("#p-other").value = ""; } }; amts.oninput = () => $$("button", amts).forEach((x) => x.setAttribute("aria-pressed", "false"));
    set("join"); addEventListener("click", (e) => { if (/#remember$/.test(e.target.closest?.("a")?.href ?? "")) set("memory"); }); if (location.hash === "#remember") set("memory");
  }
  // A story started from a school page already knows where it happened.
  document.addEventListener("click", (e) => { if (e.target.closest?.(".tell")) { const r = byId.get(+(/^#s-(\d+)$/.exec(location.hash)?.[1] ?? 0)); if (r) try { sessionStorage.setItem("where", where(r)); } catch { /* they can type it */ } setTimeout(tell); } });
  const tell = () => { const f = $("#m-where"); if (!f) return; try { f.value = sessionStorage.getItem("where") ?? f.value; sessionStorage.removeItem("where"); } catch { /* same */ } }; tell();
  // Nothing is sent from a proposal, and it says so.
  for (const f of $$("form[data-form]")) f.addEventListener("submit", (e) => { e.preventDefault(); $(".said", f)?.remove(); f.insertAdjacentHTML("beforeend", `<p class="said" role="status">${f.dataset.form === "pay" ? "This is a design proposal, so nothing was charged or sent. On the real site, AOSHS’s own secure payment form opens here." : "This is a design proposal, so nothing was sent. On the real site, this goes to the AOSHS office."}</p>`); });

  // The way into the alumni network
  for (const el of $$("[data-alumni]")) el.innerHTML = C.alumni ? `<a class="btn main" href="${esc(C.alumni)}">${el.dataset.alumni}</a>` : "<b>Opening soon</b>";

  // In the one-file preview every page is here and the part after # picks one.
  const route = () => {
    const h = decodeURIComponent(location.hash.slice(1)), id = /^s-(\d+)$/.exec(h);
    if (C.single) { if (h === "main") return; const el = h && document.getElementById(h), page = id ? "school" : $(`[data-page="${CSS.escape(h || "index")}"]`) ? h || "index" : el?.closest("[data-page]")?.dataset.page ?? "index"; for (const s of $$("[data-page]")) s.hidden = s.dataset.page !== page; for (const a of $$("#nav a")) a.getAttribute("href") === "#" + page ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); if (!id) (el && !el.dataset.page ? el.scrollIntoView() : scrollTo(0, 0)); }
    if (id) { school(+id[1]); scrollTo(0, 0); } else if ((C.single ? h === "school" : $("#school"))) school(0);
  };
  addEventListener("hashchange", route); route();
}

