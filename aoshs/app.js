{
  const C = window.AOSHS, S = window.SCHOOLS, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), plain = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const long = { ES: "Elementary", MS: "Middle", HS: "High", JHS: "Junior High", IS: "Intermediate", PS: "Primary", MHS: "Middle High", AS: "American School" };
  const say = (n) => n.replace(/\b(JHS|MHS|ES|MS|HS|IS|PS|AS)\b/g, (m) => long[m]).replace(/\b(Elementary|Middle|Junior High|High)\/(?=\w)/g, "$1 and ");
  const rows = S.map(([id, full, city, code, years, history, ours]) => { const m = full.match(/^(.*?),?\s*\(((?:['’]\d\d|encompassing|formerly|aka|a\.k\.a\.|originally|now|then|currently).*)\)(.*)$/), name = say((m ? m[1] + m[3] : full).trim()); return { id, name, aka: m ? say(m[2]) : "", city, code, years, history, ours, high: /\bHS\b|MHS|\/HS|High\b/.test(full.replace(/\(.*?\)/g, "")) || /K-12/.test(full), find: plain(`${full} ${name} ${city} ${C.places[code]}`) }; });
  const byId = new Map(rows.map((r) => [r.id, r])), list = (y) => (y ? y.split(",").flatMap((r) => { const [a, b = a] = r.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); }) : []);
  const hits = (q) => { const w = plain(q).split(" ").filter(Boolean); return rows.filter((r) => w.every((x) => r.find.includes(x))).sort((a, b) => b.high - a.high || !!b.years - !!a.years); };
  const href = (id) => (C.single ? "" : "yearbooks.html") + "#s-" + id, shelf = (r, kind) => `${C.live}/collections/${kind}/${r.code}/${r.id}/`;
  const alumni = (k) => C.alumni && k && (/\/artifact\//.test(C.alumni) ? `${C.alumni}#schools-${k}` : `${C.alumni.replace(/\/$/, "")}/schools/${k}`);

  // Menu
  const menu = $("#menu"), nav = $("#nav"), shut = () => { nav.classList.remove("open"); menu.setAttribute("aria-expanded", "false"); };
  menu.onclick = () => menu.setAttribute("aria-expanded", String(nav.classList.toggle("open"))); nav.addEventListener("click", (e) => e.target.closest("a") && shut()); addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { shut(); menu.focus(); } });

  // Home: two shelves of real yearbooks, and the search
  if ($("#shelves")) {
    const N = "#175fb8", D = "#07294f", R = "#bc2f2c", O = "#f18a00", W = "#e9eef4", K = "#4f8fdd";
    const put = (l) => `<div class="shelf">${l.map(([id, t, c, h, x = ""]) => { const y = list(byId.get(id).years), dark = c === O || c === W || c === K; return `<a href="${href(id)}" class="${x}" style="--c:${c};--h:${h}%;${dark ? "--t:#101820" : ""}" title="${esc(byId.get(id).name)}, ${y.length} years"><b>${t}</b><small aria-hidden="true">’${String(y[0]).slice(2)}</small></a>`; }).join("")}</div>`;
    $("#shelves").innerHTML = put([[276, "Kaiserslautern", N, 92], [204, "Bitburg", W, 80], [199, "Berlin", R, 88, "wide"], [259, "Heidelberg", D, 95], [229, "Frankfurt", K, 84], [311, "Munich", O, 90], [381, "Wiesbaden", W, 86, "wide"], [321, "Nürnberg", N, 93], [60, "London Central", R, 89], [693, "Rota", D, 78, "lean"]]) + put([[532, "Kubasaki", D, 88], [508, "Yokota", O, 80], [521, "Kinnick", W, 90, "wide"], [892, "E.J. King", R, 92, "out"], [527, "Zama", N, 82], [582, "Seoul", K, 91], [643, "Wagner", W, 84], [654, "George Dewey", N, 94, "wide"], [616, "Balboa", D, 87], [782, "A.T. Mahan", R, 90, "lean"]]);
    const q = $("#q-home"), box = $("#q-home-list"), show = () => { const h = q.value.trim().length > 1 ? hits(q.value).slice(0, 6) : null; box.hidden = !h; if (h) box.innerHTML = h.length ? h.map((r) => `<li><a href="${href(r.id)}">${esc(r.name)}<small>${esc([r.city, C.places[r.code]].filter(Boolean).join(", "))}</small></a></li>`).join("") : "<li><p>Nothing by that name. Try the town or the base.</p></li>"; };
    q.oninput = q.onfocus = show; q.onkeydown = (e) => { if (e.key === "Escape") box.hidden = true; if (e.key === "ArrowDown") { e.preventDefault(); $("a", box)?.focus(); } if (e.key === "Enter") $("a", box)?.click(); };
    box.onkeydown = (e) => { const l = $$("a", box), i = l.indexOf(document.activeElement); if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); (l[i + (e.key === "ArrowDown" ? 1 : -1)] ?? q).focus(); } if (e.key === "Escape") { q.focus(); box.hidden = true; } };
    box.onclick = () => { box.hidden = true; q.value = ""; }; document.addEventListener("click", (e) => { if (!e.target.closest(".find")) box.hidden = true; });
  }

  // Yearbook list
  let openSchool = () => {};
  if ($("#list")) {
    const q = $("#q"), where = $("#where"), hs = $("#hs"), out = $("#list"), more = $("#more"); let max = 40;
    where.insertAdjacentHTML("beforeend", Object.entries(C.places).sort((a, b) => a[1].localeCompare(b[1])).map(([k, n]) => `<option value="${k}">${n}</option>`).join(""));
    const strip = (r) => { const y = list(r.years); if (!y.length) return ""; const from = Math.floor(y[0] / 10) * 10, tens = Array.from({ length: Math.floor(y.at(-1) / 10) - from / 10 + 1 }, (_, i) => from + i * 10); return `<div class="tens" role="img" aria-label="Years on the shelf: ${r.years.replace(/-/g, " to ").replace(/,/g, ", ")}">${tens.map((d) => `<div><b>${d}s</b><span>${Array.from({ length: 10 }, (_, i) => `<i${y.includes(d + i) ? ' class="in"' : ""} title="${d + i}${y.includes(d + i) ? "" : ", missing"}"></i>`).join("")}</span></div>`).join("")}</div>`; };
    const body = (r) => `<div class="open">${strip(r)}<div class="row"><a class="btn main" href="${shelf(r, "yearbooks")}">Open the yearbooks</a>${r.history ? `<a class="btn" href="${shelf(r, "school-histories")}">School history</a>` : ""}${alumni(r.ours) ? `<a class="btn" href="${esc(alumni(r.ours))}">Alumni from here</a>` : ""}</div></div>`;
    const draw = () => {
      const h = (q.value.trim() ? hits(q.value) : [...rows].sort((a, b) => C.places[a.code].localeCompare(C.places[b.code]))).filter((r) => (!where.value || r.code === where.value) && (!hs.checked || r.high)), some = h.slice(0, max), groups = Map.groupBy ? Map.groupBy(some, (r) => r.code) : some.reduce((m, r) => m.set(r.code, [...(m.get(r.code) ?? []), r]), new Map());
      $("#count").textContent = h.length ? `${h.length} school${h.length === 1 ? "" : "s"}` : "Nothing matches. Try the town or the base, or choose Everywhere."; more.hidden = h.length <= max;
      out.innerHTML = [...groups].map(([c, l]) => `<h2>${C.places[c]}</h2>${l.map((r) => { const y = list(r.years); return `<details id="s-${r.id}"><summary><b>${esc(r.name)}</b><span>${y.length ? y.length > 1 ? `${y[0]} to ${y.at(-1)}` : y[0] : ""}</span><span class="aka">${esc([r.city, r.aka && r.aka[0].toUpperCase() + r.aka.slice(1)].filter(Boolean).join(". "))}</span></summary></details>`; }).join("")}`).join("");
      if (h.length === 1) fillIn($("details", out), true);
    };
    const fillIn = (d, open) => { if (!d) return; if (!$(".open", d)) d.insertAdjacentHTML("beforeend", body(byId.get(+d.id.slice(2)))); if (open) d.open = true; };
    out.addEventListener("toggle", (e) => e.target.open && fillIn(e.target), true);
    const again = () => { max = 40; draw(); }; q.oninput = again; where.onchange = again; hs.onchange = again; more.onclick = () => { const n = $$("summary", out).length; max += 60; draw(); $$("summary", out)[n]?.focus(); };
    openSchool = (id) => { const r = byId.get(id); if (!r) return; q.value = ""; hs.checked = false; where.value = r.code; max = 400; draw(); fillIn($("#s-" + id), true); requestAnimationFrame(() => { $("#s-" + id).scrollIntoView({ block: "center" }); $("summary", $("#s-" + id)).focus({ preventScroll: true }); }); };
    draw();
  }

  // The way into the alumni network
  if ($("#enter")) $("#enter").innerHTML = C.alumni ? `<a class="btn main" href="${esc(C.alumni)}">Go to the alumni network</a>` : '<span class="soon">Opening soon.</span>';

  // In the one-file preview every page is here and the part after # picks one.
  const route = () => {
    const h = decodeURIComponent(location.hash.slice(1)), id = /^s-(\d+)$/.exec(h);
    if (C.single) { if (h === "main") return; const el = h && document.getElementById(h), page = id ? "yearbooks" : $(`[data-page="${CSS.escape(h || "index")}"]`) ? h || "index" : el?.closest("[data-page]")?.dataset.page ?? "index"; for (const s of $$("[data-page]")) s.hidden = s.dataset.page !== page; for (const a of $$("#nav a")) a.getAttribute("href") === "#" + page ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); if (!id) (el && !el.dataset.page ? el.scrollIntoView() : scrollTo(0, 0)); }
    if (id) openSchool(+id[1]);
  };
  addEventListener("hashchange", route); route();
}
