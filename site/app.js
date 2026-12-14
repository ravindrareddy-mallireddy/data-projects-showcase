(() => {
  const D = window.DATA, N = D.nhs || { months: [], trusts: {}, england: {} }, E = D.epc || {}, M = D.m1;
  const BLUE = "#005eb8", ORANGE = "#c2540a", LIGHT = "#b9cde6";
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s) => document.querySelector(s);
  const fmt = (n) => (n == null ? "n/a" : Math.round(n).toLocaleString("en-GB"));
  const pct = (x, d = 1) => (x == null ? "n/a" : (x * 100).toFixed(d) + "%");
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthLabel = (m, long) => { const [y, mo] = m.split("-"); return MON[+mo - 1] + " " + (long ? y : y.slice(2)); };

  function svg(tag, attrs = {}, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function h(tag, attrs = {}, text) {
    const e = document.createElement(tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }

  /* ---------- tooltip ---------- */
  const tip = $("#tip");
  function showTip(ev, title, rows) {
    tip.replaceChildren();
    tip.appendChild(h("div", { class: "t" }, title));
    rows.forEach(([name, val, color]) => {
      const r = h("div", { class: "r" });
      const l = h("span");
      if (color) { const k = h("i"); k.style.borderColor = color; l.appendChild(k); }
      l.appendChild(document.createTextNode(name));
      r.appendChild(l); r.appendChild(h("b", {}, val));
      tip.appendChild(r);
    });
    tip.hidden = false;
    const w = tip.offsetWidth, hh = tip.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + hh > innerHeight - 8) y = ev.clientY - hh - 14;
    tip.style.left = Math.max(8, x) + "px"; tip.style.top = Math.max(8, y) + "px";
  }
  const hideTip = () => { tip.hidden = true; };
  function attachTip(node, fn) {
    node.addEventListener("pointermove", (e) => fn(e));
    node.addEventListener("pointerleave", hideTip);
    node.addEventListener("focus", () => { const r = node.getBoundingClientRect(); fn({ clientX: r.left + r.width / 2, clientY: r.top }); });
    node.addEventListener("blur", hideTip);
  }

  /* ---------- hero numbers ---------- */
  const last = N.months.length - 1;
  const rk5 = N.trusts[N.home];
  if ($("#h-nhs-1")) {
    $("#h-nhs-1").textContent = fmt(rk5.tot[last]);
    $("#h-nhs-2").textContent = pct(rk5.o52[last] / rk5.tot[last]);
    $("#h-epc-1").textContent = pct(E.NG.below / E.NG.n);
    $("#h-epc-2").textContent = pct(E.NG.reach / E.NG.below);
  }
  if ($("#h-m1-1")) { const tt = M.rows.reduce((a, r) => a + r[9], 0); $("#h-m1-1").textContent = fmt(tt); $("#h-m1-2").textContent = "£" + (tt * M.rate / 1e6).toFixed(1) + "m"; }
  const hasN = !!$("#nhs-tiles"), hasE = !!$("#epc-tiles");

  /* ================= PROJECT 1 ================= */
  const engShare = (key) => N.months.map((_, i) => N.england[key][i] / N.england.tot[i]);
  const S = { code: N.home, metric: "o52" };
  const names = {};
  const dl = $("#trust-list") || h("datalist");
  Object.entries(N.trusts).forEach(([c, t]) => {
    names[t.name.toLowerCase()] = c;
    const o = h("option"); o.value = t.name; dl.appendChild(o);
  });
  const tin = $("#trust-input") || h("input");
  if (hasN) tin.value = N.trusts[S.code].name;
  tin.addEventListener("focus", () => tin.select());
  tin.addEventListener("input", () => {
    const c = names[tin.value.trim().toLowerCase()];
    if (c && c !== S.code) { S.code = c; renderNhs(); }
  });
  tin.addEventListener("blur", () => { tin.value = N.trusts[S.code].name; });
  document.querySelectorAll('input[name="metric"]').forEach((r) => r.addEventListener("change", () => { S.metric = r.value; renderNhs(); }));

  const METRIC = {
    o52: { title: "Share of waiting list over 52 weeks", fmt: (v) => pct(v, 2), share: true },
    w18: { title: "Share seen within 18 weeks", fmt: (v) => pct(v, 1), share: true },
    tot: { title: "People on the waiting list", fmt: fmt, share: false },
  };

  function renderNhs() {
    const t = N.trusts[S.code], m = METRIC[S.metric];
    const tr = t.tot[last], o = t.o52[last], w = t.w18[last];
    const eo = N.england.o52[last] / N.england.tot[last], ew = N.england.w18[last] / N.england.tot[last];
    const gap = o / tr - eo;
    const tiles = $("#nhs-tiles"); tiles.replaceChildren();
    [
      ["People waiting, " + monthLabel(N.months[last], true), fmt(tr), "12 months earlier: " + fmt(t.tot[last - 12])],
      ["Over 52 weeks", pct(o / tr, 2), fmt(o) + " people; England " + pct(eo, 2)],
      ["Seen within 18 weeks", pct(w / tr), "England " + pct(ew) + " (target 92%)"],
      ["Gap to England, over 52 weeks", (gap >= 0 ? "+" : "") + (gap * 100).toFixed(2) + " pts", gap > 0 ? "Worse than England" : "Better than England"],
    ].forEach(([k, v, d]) => {
      const x = h("div", { class: "tile" });
      x.appendChild(h("div", { class: "k" }, k)); x.appendChild(h("div", { class: "v" }, v)); x.appendChild(h("div", { class: "d" }, d));
      tiles.appendChild(x);
    });

    const series = [];
    const own = t[S.metric];
    series.push({ name: t.name, color: BLUE, vals: m.share ? own.map((v, i) => (v == null ? null : v / t.tot[i])) : own });
    if (m.share) series.push({ name: "England", color: ORANGE, vals: engShare(S.metric) });
    $("#line-title").textContent = m.title;
    $("#line-sub").textContent = m.share ? t.name + " compared with England (England is a share of submitted data)" : t.name + ": England is left out because its count is not comparable (see note below)";
    const lg = $("#line-legend"); lg.replaceChildren();
    series.forEach((s) => { const sp = h("span"); const k = h("i", { class: "key" }); k.style.borderColor = s.color; sp.appendChild(k); sp.appendChild(document.createTextNode(s.name)); lg.appendChild(sp); });
    lineChart($("#line-chart"), series, m.fmt, !m.share);
    lineTable(series, m.fmt);
    specBars(t);
  }

  function nice(max) {
    const p = Math.pow(10, Math.floor(Math.log10(max))), f = max / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 4 ? 4 : f <= 8 ? 8 : 10) * p;
  }

  function lineChart(host, series, f, zero) {
    host.replaceChildren();
    const W = Math.max(320, host.clientWidth), H = 300, L = 54, R = 14, T = 12, B = 30;
    const all = series.flatMap((s) => s.vals.filter((v) => v != null));
    let lo = zero ? 0 : Math.min(...all), hi = Math.max(...all);
    if (!zero) lo = 0; // honest baseline: shares start at zero
    const top = nice(hi * 1.08);
    const x = (i) => L + (i * (W - L - R)) / (N.months.length - 1);
    const y = (v) => T + (1 - (v - lo) / (top - lo)) * (H - T - B);
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "presentation" }, host);
    const g = svg("g", { class: "grid" }, s), ax = svg("g", { class: "axis" }, s);
    for (let k = 0; k <= 4; k++) {
      const v = lo + ((top - lo) * k) / 4;
      svg("line", { x1: L, x2: W - R, y1: y(v), y2: y(v) }, g);
      const lab = svg("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, ax);
      lab.textContent = zero ? (v >= 1000 ? Math.round(v / 1000) + "k" : v) : (v * 100).toFixed(v * 100 < 10 ? 1 : 0) + "%";
    }
    N.months.forEach((m, i) => {
      if (i % 3 !== (last % 3)) return;
      const t = svg("text", { x: x(i), y: H - 8, "text-anchor": "middle" }, ax);
      t.textContent = monthLabel(m);
    });
    series.forEach((se) => {
      let d = "", pen = false;
      se.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); pen = true; });
      svg("path", { d, fill: "none", stroke: se.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, s);
      const li = se.vals.length - 1;
      if (se.vals[li] != null) svg("circle", { cx: x(li), cy: y(se.vals[li]), r: 4.5, fill: se.color, stroke: "#fff", "stroke-width": 2 }, s);
    });
    const cross = svg("line", { y1: T, y2: H - B, stroke: "#8798a8", "stroke-width": 1, visibility: "hidden" }, s);
    const dots = series.map((se) => svg("circle", { r: 5, fill: se.color, stroke: "#fff", "stroke-width": 2, visibility: "hidden" }, s));
    const hit = svg("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: "transparent", tabindex: 0, role: "img", "aria-label": "Chart values by month. Use left and right arrow keys." }, s);
    let cur = last;
    const at = (i, ev) => {
      cur = i;
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      series.forEach((se, k) => { const v = se.vals[i]; if (v == null) dots[k].setAttribute("visibility", "hidden"); else { dots[k].setAttribute("cx", x(i)); dots[k].setAttribute("cy", y(v)); dots[k].setAttribute("visibility", "visible"); } });
      showTip(ev, monthLabel(N.months[i], true), series.map((se) => [se.name, f(se.vals[i]), se.color]));
    };
    const idx = (ev) => { const r = s.getBoundingClientRect(); const px = ((ev.clientX - r.left) / r.width) * W; return Math.max(0, Math.min(N.months.length - 1, Math.round(((px - L) / (W - L - R)) * (N.months.length - 1)))); };
    hit.addEventListener("pointermove", (ev) => at(idx(ev), ev));
    const off = () => { hideTip(); cross.setAttribute("visibility", "hidden"); dots.forEach((d) => d.setAttribute("visibility", "hidden")); };
    hit.addEventListener("pointerleave", off); hit.addEventListener("blur", off);
    hit.addEventListener("keydown", (ev) => {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      ev.preventDefault();
      const i = Math.max(0, Math.min(N.months.length - 1, cur + (ev.key === "ArrowRight" ? 1 : -1)));
      const r = s.getBoundingClientRect(); at(i, { clientX: r.left + (x(i) / W) * r.width, clientY: r.top + 40 });
    });
  }

  function lineTable(series, f) {
    const box = $("#line-table"); box.replaceChildren();
    const sc = h("div", { class: "scroll" }), tb = h("table"), hd = h("thead"), tr = h("tr");
    tr.appendChild(h("th", {}, "Month")); series.forEach((s) => tr.appendChild(h("th", {}, s.name)));
    hd.appendChild(tr); tb.appendChild(hd);
    const bd = h("tbody");
    N.months.forEach((m, i) => { const r = h("tr"); r.appendChild(h("td", {}, monthLabel(m, true))); series.forEach((s) => r.appendChild(h("td", {}, f(s.vals[i])))); bd.appendChild(r); });
    tb.appendChild(bd); sc.appendChild(tb); box.appendChild(sc);
  }

  function hbar(host, rows, max, opts = {}) {
    // rows: {name, value, label, tip:[title, rows], mark}
    host.replaceChildren();
    rows.forEach((r) => {
      const row = h("div", { class: "hrow", tabindex: 0 });
      const n = h("span", { class: "n", title: r.name }, r.name);
      const bar = h("span", { class: "bar" });
      const b = h("b"); b.style.width = Math.max(0.5, (r.value / max) * 100) + "%"; if (r.color) b.style.background = r.color;
      bar.appendChild(b);
      if (r.mark != null) { const u = h("u"); u.style.left = (r.mark / max) * 100 + "%"; bar.appendChild(u); }
      row.append(n, bar, h("span", { class: "v" }, r.label));
      attachTip(row, (ev) => showTip(ev, r.tip[0], r.tip[1]));
      host.appendChild(row);
    });
  }

  function specBars(t) {
    const rows = t.spec.filter((s) => s[1] > 0).slice(0, 8);
    $("#spec-sub").textContent = "Top 8 specialties at " + t.name.replace(/ NHS.*$/, "") + " by people waiting over 52 weeks, " + monthLabel(N.months[last], true);
    const max = Math.max(1, ...rows.map((r) => r[2]));
    hbar($("#spec-chart"), rows.map((r) => ({
      name: r[0], value: r[2], label: fmt(r[2]),
      tip: [r[0], [["Waiting over 52 weeks", fmt(r[2])], ["On the list", fmt(r[1])], ["Share over 52 weeks", pct(r[1] ? r[2] / r[1] : 0, 1)]]],
    })), max);
  }

  /* ================= PROJECT 2 ================= */
  const AGE_ORDER = ["Before 1900", "1900-1929", "1930-1949", "1950-1966", "1967-1975", "1976-1982", "1983-1990", "1991-1995", "1996-2002", "2003-2006", "2007 onwards", "Unknown"];
  const BANDS = "ABCDEFG".split("");
  const districts = Object.keys(E).filter((k) => k !== "NG").sort((a, b) => (+a.slice(2)) - (+b.slice(2)));
  const sel = $("#district-select") || h("select");
  [["NG", "All NG postcodes (29 districts)"], ...districts.map((d) => [d, d + " (" + E[d].las.split("; ").join(", ") + ")"])].forEach(([v, t]) => { const o = h("option", {}, t); o.value = v; sel.appendChild(o); });
  const ES = { d: "NG" };
  sel.addEventListener("change", () => { ES.d = sel.value; renderEpc(); });

  const shares = districts.map((d) => E[d].below / E[d].n);
  const sLo = Math.min(...shares), sHi = Math.max(...shares);
  if (hasE) { $(".ramp span:first-child").textContent = pct(sLo, 0); $(".ramp span:last-child").textContent = pct(sHi, 0); }
  const mix = (a, b, t) => a.map((c, i) => Math.round(c + (b[i] - c) * t));
  const ramp = (t) => "rgb(" + mix([219, 231, 245], [0, 58, 120], t).join(",") + ")";

  function drawMap() {
    const host = $("#map"); host.replaceChildren();
    const W = Math.max(300, host.clientWidth), H = Math.round(W * 0.82), P = 34;
    const lats = districts.map((d) => E[d].lat), lons = districts.map((d) => E[d].lon);
    const la0 = Math.min(...lats), la1 = Math.max(...lats), lo0 = Math.min(...lons), lo1 = Math.max(...lons);
    const k = Math.cos(((la0 + la1) / 2) * Math.PI / 180); // keep the shape true at this latitude
    const sx = (W - 2 * P) / ((lo1 - lo0) * k), sy = (H - 2 * P) / (la1 - la0), sc = Math.min(sx, sy);
    const ox = (W - (lo1 - lo0) * k * sc) / 2, oy = (H - (la1 - la0) * sc) / 2;
    const X = (lo) => ox + (lo - lo0) * k * sc, Y = (la) => H - oy - (la - la0) * sc;
    const maxN = Math.max(...districts.map((d) => E[d].n));
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": "District map" }, host);
    [...districts].sort((a, b) => E[b].n - E[a].n).forEach((d) => {
      const e = E[d], r = 7 + 17 * Math.sqrt(e.n / maxN), sh = e.below / e.n;
      const c = svg("circle", { cx: X(e.lon), cy: Y(e.lat), r, fill: ramp((sh - sLo) / (sHi - sLo || 1)), "fill-opacity": 0.92, tabindex: 0, role: "button", "aria-label": d + ", " + pct(sh) + " below band C", class: d === ES.d ? "sel" : "" }, s);
      const go = () => { ES.d = d; sel.value = d; renderEpc(); };
      c.addEventListener("click", go);
      c.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(); } });
      attachTip(c, (ev) => showTip(ev, d + " · " + e.las.split("; ").join(", "), [["Homes", fmt(e.n)], ["Below band C", pct(sh)], ["Est. yearly cost", e.cost ? "£" + fmt(e.cost) : "n/a"]]));
    });
    // labels for the biggest districts only, to avoid clutter
    [...districts].sort((a, b) => E[b].n - E[a].n).slice(0, 8).forEach((d) => {
      const t = svg("text", { x: X(E[d].lon), y: Y(E[d].lat) + 4, "text-anchor": "middle", style: "font-size:10px;font-weight:600;fill:#fff;pointer-events:none" }, s);
      const sh = (E[d].below / E[d].n - sLo) / (sHi - sLo || 1);
      t.style.fill = sh > 0.45 ? "#fff" : "#16202b"; t.textContent = d;
    });
  }

  function renderEpc() {
    const e = E[ES.d], ng = E.NG;
    const tiles = $("#epc-tiles"); tiles.replaceChildren();
    [
      ["Homes with an EPC", fmt(e.n), ES.d === "NG" ? "29 districts" : e.las.split("; ").join(", ")],
      ["Below band C", pct(e.below / e.n), fmt(e.below) + " homes" + (ES.d === "NG" ? "" : "; NG " + pct(ng.below / ng.n))],
      ["Est. yearly energy cost", e.cost ? "£" + fmt(e.cost) : "n/a", "per home, Oct-Dec 2026 cap" + (ES.d === "NG" ? "" : "; NG £" + fmt(ng.cost))],
      ["Below-C homes that could reach C", pct(e.reach / e.below), "by the certificate's own estimate"],
    ].forEach(([k, v, d]) => { const x = h("div", { class: "tile" }); x.append(h("div", { class: "k" }, k), h("div", { class: "v" }, v), h("div", { class: "d" }, d)); tiles.appendChild(x); });
    drawMap(); bandChart(e); ageChart(e, ng); heatChart(e);
  }

  function bandChart(e) {
    const host = $("#band-chart"); host.replaceChildren();
    $("#band-sub").textContent = "Homes in each band (A best, G worst), " + (ES.d === "NG" ? "all NG" : ES.d);
    const W = Math.max(280, host.clientWidth), H = 190, L = 8, R = 8, T = 18, B = 24;
    const max = Math.max(...e.bands), bw = (W - L - R) / 7;
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "presentation" }, host);
    BANDS.forEach((b, i) => {
      const v = e.bands[i], bh = (v / max) * (H - T - B), x = L + i * bw + bw * 0.2, w = bw * 0.6, y = H - B - bh;
      const r = svg("path", { d: `M${x} ${H - B}V${y + 4}Q${x} ${y} ${x + 4} ${y}H${x + w - 4}Q${x + w} ${y} ${x + w} ${y + 4}V${H - B}Z`, fill: i < 3 ? LIGHT : BLUE, tabindex: 0, "aria-label": `Band ${b}: ${fmt(v)} homes` }, s);
      attachTip(r, (ev) => showTip(ev, "Band " + b, [["Homes", fmt(v)], ["Share", pct(v / e.n)]]));
      const t = svg("text", { x: x + w / 2, y: H - 8, "text-anchor": "middle", class: "lbl" }, s); t.textContent = b;
      const lbl = svg("text", { x: x + w / 2, y: y - 5, "text-anchor": "middle", class: "lbl" }, s); lbl.textContent = pct(v / e.n, 0);
    });
  }

  function ageChart(e, ng) {
    const rows = AGE_ORDER.filter((a) => e.age[a] && e.age[a][0] >= 30).map((a) => {
      const [n, b] = e.age[a], g = ng.age[a];
      return { name: a, value: b / n, mark: g[1] / g[0], label: pct(b / n, 0), tip: [a, [["Homes", fmt(n)], ["Below band C", pct(b / n)], ["NG average for this age", pct(g[1] / g[0])]]] };
    });
    hbar($("#age-chart"), rows, 1);
  }

  function heatChart(e) {
    $("#heat-sub").textContent = "Share of homes by main heating system, " + (ES.d === "NG" ? "all NG" : ES.d);
    const rows = Object.entries(e.heat).slice(0, 8).map(([k, v]) => ({ name: k, value: v / e.n, label: pct(v / e.n, 1), tip: [k, [["Homes", fmt(v)], ["Share", pct(v / e.n, 2)]]] }));
    hbar($("#heat-chart"), rows, rows[0].value);
  }

  /* ================= PROJECT 3 ================= */
  const hasF = !!$("#fr-tiles");
  const FS = { dir: "all", day: "all" };
  document.querySelectorAll('input[name="dir"]').forEach((r) => r.addEventListener("change", () => { FS.dir = r.value; renderFr(); }));
  document.querySelectorAll('input[name="daytype"]').forEach((r) => r.addEventListener("change", () => { FS.day = r.value; renderFr(); }));
  const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const sum0 = () => ({ veh: 0, hgv: 0, iv: 0, slow: 0, hs: 0, dl: 0 });
  const add = (a, r, o) => { a.veh += r[o]; a.hgv += r[o + 1]; a.iv += r[o + 2]; a.slow += r[o + 3]; a.hs += r[o + 4]; a.dl += r[o + 5]; };
  const dayOk = (dow) => FS.day === "all" || (FS.day === "wd" ? dow < 5 : dow >= 5);
  const dirOk = (d) => FS.dir === "all" || +FS.dir === d;

  function colChart(host, labels, vals, f, unit, tickEvery) {
    host.replaceChildren();
    const W = Math.max(300, host.clientWidth), H = 250, L = 46, R = 8, T = 12, B = 30;
    const top = nice(Math.max(...vals, 1e-9) * 1.08);
    const bw = (W - L - R) / vals.length;
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "presentation" }, host);
    const g = svg("g", { class: "grid" }, s), ax = svg("g", { class: "axis" }, s);
    for (let k = 0; k <= 4; k++) {
      const v = (top * k) / 4, yy = T + (1 - v / top) * (H - T - B);
      svg("line", { x1: L, x2: W - R, y1: yy, y2: yy }, g);
      const t = svg("text", { x: L - 6, y: yy + 4, "text-anchor": "end" }, ax); t.textContent = f(v, true);
    }
    const mx = Math.max(...vals);
    vals.forEach((v, i) => {
      const bh = (v / top) * (H - T - B), x = L + i * bw + bw * 0.15, w = bw * 0.7, y = H - B - bh;
      const r = svg("rect", { x, y, width: w, height: Math.max(0.5, bh), rx: 2, fill: BLUE, tabindex: 0, "aria-label": labels[i] + ": " + f(v) }, s);
      attachTip(r, (ev) => showTip(ev, labels[i], [[unit, f(v)]]));
      if (i % tickEvery === 0) { const t = svg("text", { x: x + w / 2, y: H - 10, "text-anchor": "middle" }, ax); t.textContent = labels[i].length > 6 ? labels[i].replace(/ 20(\d\d)$/, " $1") : labels[i].slice(0, 5); }
    });
  }

  function renderFr() {
    const T = sum0(), hour = Array.from({ length: 24 }, sum0), sec = M.sections.map(sum0), dow = Array.from({ length: 7 }, sum0);
    M.rows.forEach((r) => { if (!dirOk(r[0]) || !dayOk(r[2])) return; add(T, r, 4); add(hour[r[3]], r, 4); add(sec[r[1]], r, 4); });
    const mon = M.months.map(() => sum0());
    M.mrows.forEach((r) => { if (!dirOk(r[0]) || !(FS.day === "all" || (FS.day === "wd") === (r[1] === 0))) return; add(mon[r[2]], r, 3); });
    const tiles = $("#fr-tiles"); tiles.replaceChildren();
    [
      ["HGV share of vehicles", pct(T.hgv / T.veh), fmt(T.hgv) + " of " + fmt(T.veh) + " detector counts"],
      ["Slow quarter-hours", pct(T.slow / T.iv, 2), "average speed under 50 mph"],
      ["HGV delay hours", fmt(T.dl), T.hs ? (T.dl * 60 / T.hs).toFixed(1) + " min per HGV in slow traffic" : ""],
      ["Value of that time", "£" + (T.dl * M.rate / 1e6).toFixed(2) + "m", "at £" + M.rate + " per vehicle-hour"],
    ].forEach(([k, v, d]) => { const x = h("div", { class: "tile" }); x.append(h("div", { class: "k" }, k), h("div", { class: "v" }, v), h("div", { class: "d" }, d)); tiles.appendChild(x); });
    const hl = hour.map((_, i) => String(i).padStart(2, "0") + ":00");
    colChart($("#fr-hgv"), hl, hour.map((a) => (a.veh ? a.hgv / a.veh : 0)), (v, ax) => pct(v, ax ? 0 : 1), "HGV share", 3);
    colChart($("#fr-hour"), hl, hour.map((a) => a.dl), (v) => fmt(v), "HGV delay hours", 3);
    colChart($("#fr-mon"), M.months.map((m) => monthLabel(m, true)), mon.map((a) => a.dl), (v) => fmt(v), "HGV delay hours", 2);
    const rows = M.sections.map((n, i) => ({ name: n, value: sec[i].dl, label: fmt(sec[i].dl), tip: [n, [["HGV delay hours", fmt(sec[i].dl)], ["Slow quarter-hours", pct(sec[i].slow / sec[i].iv, 2)], ["HGV share", pct(sec[i].hgv / sec[i].veh)], ["Section length", M.km[i].toFixed(1) + " km (straight line)"]]] }));
    hbar($("#fr-sec"), rows, Math.max(1, ...rows.map((r) => r.value)));
  }

  /* ---------- screenshots lightbox ---------- */
  const lb = $("#lightbox") || h("dialog"), lbi = lb.querySelector("img") || h("img");
  document.querySelectorAll(".shot").forEach((b) => b.addEventListener("click", () => { lbi.src = b.dataset.src; lbi.alt = b.dataset.alt; lb.showModal(); }));
  lb.addEventListener("click", (ev) => { if (ev.target === lb || ev.target.classList.contains("close")) lb.close(); });

  /* ---------- go ---------- */
  const all = () => { if (hasN) renderNhs(); if (hasE) renderEpc(); if (hasF) renderFr(); };
  all();
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(all, 150); });
})();
