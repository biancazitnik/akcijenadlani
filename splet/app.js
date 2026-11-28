{
const KEY = "akcije-seznam-v1";
let D = null;
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const eur = (x) => x == null ? "–" : x.toFixed(2).replace(".", ",") + " €";
const nf = new Intl.NumberFormat("sl-SI", { maximumFractionDigits: 3 });
const qty = (o) => !o.quantity || !o.unit ? "" : (o.pack_count > 1 ? `${o.pack_count} × ` : "") + nf.format(o.quantity) + " " + o.unit;
const dname = (o) => !o.brand || o.name.toLowerCase().includes(o.brand.toLowerCase()) ? o.name : o.brand + " " + o.name;
const dte = (d) => { if (!d) return ""; const x = new Date(d); return `${x.getDate()}. ${x.getMonth() + 1}.`; };
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const plural = (n, f) => `${n} ${n % 100 === 1 ? f[0] : n % 100 === 2 ? f[1] : n % 100 === 3 || n % 100 === 4 ? f[2] : f[3]}`;
const PON = ["ponudba", "ponudbi", "ponudbe", "ponudb"];
const unitP = (o) => o.calc.unitPrice != null ? `${eur(o.calc.unitPrice)}/${o.calc.unitLabel}` : "";
const uval = (o) => o.calc.unitPrice ?? o.calc.effectivePrice;
const img = (src, alt = "") => src ? `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : "";

/* ---------- seznam za nakup ---------- */
const readL = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
let mem = null;
const getL = () => mem ?? (mem = readL());
const setL = (l) => { mem = l; try { localStorage.setItem(KEY, JSON.stringify(l)); } catch {} navCount(); };
const onList = (id) => getL().some((x) => x.id === id);
function toggle(id) {
  const l = getL();
  if (l.some((x) => x.id === id)) setL(l.filter((x) => x.id !== id));
  else { const o = D.offers.find((x) => x.id === id); setL([...l, { id, count: 1, done: false, retailer: o.retailer_name }]); }
}
const addBtn = (o) => `<button class="k-add ${onList(o.id) ? "on" : ""}" data-add="${o.id}" aria-pressed="${onList(o.id)}">${onList(o.id) ? "✓ Na seznamu" : "+ Na seznam za nakup"}</button>`;
const plusBtn = (o) => `<button class="k-plus ${onList(o.id) ? "on" : ""}" data-add="${o.id}" aria-pressed="${onList(o.id)}" aria-label="Seznam za nakup: ${esc(dname(o))}">${onList(o.id) ? "✓" : "+"}</button>`;

/* ---------- izračuni ---------- */
const today = new Date().toISOString().slice(0, 10);
function filt(list, s) {
  let l = list;
  if (s.trgovina) l = l.filter((o) => o.retailer_slug === s.trgovina);
  if (s.znamka === "lastne") l = l.filter((o) => o.private_label);
  if (s.znamka === "znamke") l = l.filter((o) => !o.private_label);
  return l;
}
function sortO(l, k) {
  const s = [...l];
  if (k === "prihranek") s.sort((a, b) => (b.calc.savings ?? -1) - (a.calc.savings ?? -1));
  else if (k === "cena-enota") s.sort((a, b) => (a.calc.unitPrice ?? 1e9) - (b.calc.unitPrice ?? 1e9));
  else s.sort((a, b) => (b.calc.discountPct ?? -1) - (a.calc.discountPct ?? -1));
  return s;
}
function compareRows(offers) {
  const rows = [], used = new Set();
  const nRet = (l) => new Set(l.map((o) => o.retailer_slug)).size;
  const bucket = (l, key) => { const m = new Map(); for (const o of l) { const k = key(o); if (k) m.set(k, [...(m.get(k) || []), o]); } return m; };
  const push = (k, match, l) => {
    const by = {};
    for (const o of l) { const c = by[o.retailer_slug]; if (!c || uval(o) < uval(c)) by[o.retailer_slug] = o; }
    const best = Object.values(by).sort((a, b) => uval(a) - uval(b))[0];
    rows.push({ k, match, title: match === "exact" ? dname(best) : cap(best.generic || best.group_name || best.name), best, by });
    l.forEach((o) => used.add(o.id));
  };
  for (const [k, l] of bucket(offers, (o) => o.product_id && "p" + o.product_id)) if (nRet(l) >= 2) push(k, "exact", l);
  for (const [k, l] of bucket(offers.filter((o) => !used.has(o.id)), (o) => o.group_id && "g" + o.group_id)) if (nRet(l) >= 2) push(k, "similar", l);
  return rows.sort((a, b) => Object.keys(b.by).length - Object.keys(a.by).length || a.title.localeCompare(b.title, "sl"));
}
function brandVsOwn(offers) {
  const g = new Map();
  for (const o of offers) if (o.group_id && o.calc.unitPrice != null) g.set(o.group_id, [...(g.get(o.group_id) || []), o]);
  const min = (l) => l.reduce((m, o) => (o.calc.unitPrice < m.calc.unitPrice ? o : m));
  const rows = [];
  for (const [, l] of g) {
    const own = l.filter((o) => o.private_label), br = l.filter((o) => !o.private_label && o.brand);
    if (!own.length || !br.length) continue;
    const b = min(br), p = min(own);
    rows.push({ title: cap(p.generic || p.group_name), b, p, diff: Math.round((1 - p.calc.unitPrice / b.calc.unitPrice) * 100) });
  }
  return rows.sort((a, b) => b.diff - a.diff);
}

/* ---------- gradniki ---------- */
function card(o) {
  const c = o.calc, cond = [];
  if (o.multi_buy_pay && o.multi_buy_get) cond.push(`${o.multi_buy_pay} + ${o.multi_buy_get - o.multi_buy_pay}`);
  if (o.loyalty_card) cond.push("s kartico zvestobe");
  if (o.weekend_only) cond.push("vikend akcija");
  return `<article class="card k-card">
    ${c.discountPct != null ? `<span class="badge-off">−${c.discountPct} %</span>` : ""}
    <a href="/izdelek/${o.product_id}" class="k-img">${img(o.image, o.name)}</a>
    <div class="k-store">${esc(o.retailer_name)}</div>
    <div class="k-price num">${eur(o.promo_price)}</div>
    ${c.savings != null && c.discountSource === "regular" ? `<div style="font-size:14px"><s class="text-muted">${eur(o.regular_price)}</s> <span class="k-off">prihranek ${eur(c.savings)}</span></div>`
      : c.discountSource === "multibuy" ? `<div class="k-off" style="font-size:14px">prihranek ${eur(c.savings)} ob nakupu ${o.multi_buy_get} kosov</div>` : ""}
    <h3 style="font-weight:600;line-height:1.3;margin:0">${esc(dname(o))}</h3>
    ${o.private_label ? `<span class="k-tag own">lastna znamka</span>` : ""}
    <div class="k-small">${esc(qty(o))}${unitP(o) ? ` · <span class="num">${unitP(o)}</span>` : ""} · do ${dte(o.valid_to)}</div>
    ${cond.length ? `<div class="k-row" style="gap:4px">${cond.map((x) => `<span class="k-tag o">${esc(x)}</span>`).join("")}</div>` : ""}
    <div style="margin-top:auto;padding-top:4px"><a class="k-src" href="/letak/${o.flyer_id}/${o.page_no}/${o.id}">${esc(o.retailer_name)}: ${esc(o.flyer_title)}, str. ${o.page_no}</a></div>
    ${addBtn(o)}
  </article>`;
}
const grid = (l) => l.length ? `<div class="k-grid">${l.map(card).join("")}</div>` : `<div class="card k-empty text-muted">Ni ponudb za izbrane filtre.</div>`;

function compareTable(offers) {
  const rows = compareRows(offers);
  if (!rows.length) return `<div class="card k-empty text-muted">Ni izdelkov, ki bi bili v akciji v vsaj dveh trgovinah.</div>`;
  const cols = D.retailers.filter((r) => rows.some((x) => x.by[r.slug]));
  return `<div class="card k-scroll"><table class="tbl"><thead><tr><th>Izdelek</th>${cols.map((r) => `<th>${esc(r.name)}</th>`).join("")}<th>Najboljša cena/enoto</th></tr></thead><tbody>
  ${rows.map((row) => `<tr><td><div class="k-cell" style="min-width:220px;gap:10px"><span class="k-thumb">${img(row.best.image)}</span><div>
      <a href="/izdelek/${row.best.product_id}" style="font-weight:600">${esc(row.title)}</a>
      <div class="k-tag ${row.match === "exact" ? "g" : "o"}" style="margin-top:2px">${row.match === "exact" ? "enak izdelek" : "podobni izdelki različnih znamk"}</div></div></div></td>
    ${cols.map((r) => { const o = row.by[r.slug]; if (!o) return `<td class="k-small">ni v akciji</td>`; const best = o.id === row.best.id;
      return `<td class="num"><span class="k-cell"><a href="/letak/${o.flyer_id}/${o.page_no}/${o.id}" style="${best ? "font-weight:800;color:var(--color-brand)" : ""}">${eur(o.promo_price)}</a>${plusBtn(o)}</span>
        ${best ? `<span class="k-best">najceneje</span>` : ""}${row.match === "similar" ? `<span class="k-small" style="display:block;font-size:12px">${esc(o.brand || o.name)}</span>` : ""}
        ${o.private_label ? `<span class="k-tag own" style="display:block;margin-top:2px">lastna znamka</span>` : ""}<span class="k-small" style="display:block;font-size:12px">${esc(qty(o))}</span></td>`; }).join("")}
    <td class="num" style="font-weight:700;white-space:nowrap">${unitP(row.best) || eur(row.best.calc.effectivePrice)}</td></tr>`).join("")}
  </tbody></table></div>`;
}

const SORTS = [["popust", "Najvišji popust"], ["prihranek", "Največji prihranek €"], ["cena-enota", "Najnižja cena/kg ali l"]];
const BRANDS = [["", "Vse znamke"], ["znamke", "Blagovne znamke"], ["lastne", "Lastne blagovne znamke"]];
function browser(path, s, base, { retailers = true, cheapest = false } = {}) {
  const view = s.pogled === "primerjalnik" ? "primerjalnik" : "trznica";
  const link = (patch) => path + "?" + new URLSearchParams(Object.entries({ ...s, ...patch }).filter(([, v]) => v)).toString();
  const counts = {}; for (const o of base) counts[o.retailer_slug] = (counts[o.retailer_slug] || 0) + 1;
  const l = filt(base, s);
  let cheap = "";
  if (cheapest) {
    const best = {}; for (const o of base) { if (o.calc.unitPrice == null || o.calc.unitLabel === "kos") continue; const c = best[o.retailer_slug]; if (!c || o.calc.unitPrice < c.calc.unitPrice) best[o.retailer_slug] = o; }
    const arr = Object.values(best).sort((a, b) => a.calc.unitPrice - b.calc.unitPrice);
    if (arr.length) cheap = `<div class="k-row" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px"><span class="k-small" style="white-space:nowrap">Najceneje po trgovinah</span>${arr.map((o) => `<a class="card" style="padding:8px 12px;min-width:150px" href="/letak/${o.flyer_id}/${o.page_no}/${o.id}"><div class="k-store" style="margin:0">${esc(o.retailer_name)}</div><div class="num" style="font-weight:800;font-size:18px;color:var(--color-brand)">${unitP(o)}</div><div class="k-small" style="font-size:12px">${esc(o.name)}</div></a>`).join("")}</div>`;
  }
  return `<div style="display:flex;flex-direction:column;gap:14px">${cheap}
    ${retailers ? `<div class="k-row"><a class="chip ${!s.trgovina ? "on" : ""}" href="${link({ trgovina: "" })}">Vse trgovine <span style="opacity:.7">${base.length}</span></a>${D.retailers.map((r) => `<a class="chip ${s.trgovina === r.slug ? "on" : ""}" href="${link({ trgovina: r.slug })}">${esc(r.name)} <span style="opacity:.7">${counts[r.slug] || 0}</span></a>`).join("")}</div>` : ""}
    <div class="k-between"><div class="k-row">${SORTS.map(([k, t]) => `<a class="chip ${(s.razvrsti || "popust") === k ? "on" : ""}" href="${link({ razvrsti: k })}">${t}</a>`).join("")}</div>
      <div class="k-soft">${BRANDS.map(([k, t]) => `<a href="${link({ znamka: k })}"><button tabindex="-1" class="${(s.znamka || "") === k ? "on" : ""}">${t}</button></a>`).join("")}</div>
      <div class="k-seg"><a href="${link({ pogled: "" })}"><button tabindex="-1" class="${view === "trznica" ? "on" : ""}">Tržnica</button></a><a href="${link({ pogled: "primerjalnik" })}"><button tabindex="-1" class="${view !== "trznica" ? "on" : ""}">Primerjalnik</button></a></div></div>
    ${view === "primerjalnik" ? compareTable(l) : grid(sortO(l, s.razvrsti))}</div>`;
}
const catTiles = (active) => {
  const n = {}; for (const o of D.offers) n[o.category_slug] = (n[o.category_slug] || 0) + 1;
  return `<div class="k-cats">${D.cats.map((c) => `<a href="/kategorije/${c.slug}"><button class="card ${active === c.slug ? "on" : ""}" style="width:100%" tabindex="-1"><div style="font-weight:600;font-size:14px">${esc(c.name)}</div><div class="k-small" style="font-size:12px">${plural(n[c.slug] || 0, PON)}</div></button></a>`).join("")}</div>`;
};

/* ---------- graf gibanja cene (SVG) ---------- */
const COLORS = ["#0f4d34", "#f26a1b", "#2f6fb0", "#8a5cc2", "#c0392b", "#16a085", "#7f8c8d"];
function chart(weeks, W, H) {
  const names = [...new Set(weeks.flatMap((w) => Object.keys(w.prices)))];
  const vals = weeks.flatMap((w) => Object.values(w.prices));
  const lo = Math.min(...vals) * 0.95, hi = Math.max(...vals) * 1.05, L = 44, R = 10, T = 10, B = 24;
  const x = (i) => L + (weeks.length === 1 ? 0 : (i * (W - L - R)) / (weeks.length - 1));
  const y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const lines = names.map((n, k) => { const pts = weeks.map((w, i) => w.prices[n] != null ? [x(i), y(w.prices[n])] : null).filter(Boolean);
    return `<polyline fill="none" stroke="${COLORS[k % 7]}" stroke-width="2.5" points="${pts.map((p) => p.join(",")).join(" ")}"/>${pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${COLORS[k % 7]}"/>`).join("")}`; }).join("");
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#5a6a62">${v.toFixed(2).replace(".", ",")}</text><line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#d9e0dc"/>`).join("");
  const xl = weeks.map((w, i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#5a6a62">${dte(w.week)}</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Gibanje najnižje cene na enoto">${ticks}${xl}${lines}</svg>
    <div class="k-row" style="gap:4px 12px;font-size:12px">${names.map((n, k) => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${COLORS[k % 7]}"></span> ${esc(n)}</span>`).join("")}</div>`;
}

/* ---------- strani ---------- */
const P = {
  "": (s) => {
    const l = D.offers.filter((o) => o.calc.discountPct != null);
    return `<section class="k-hero"><div class="wrap"><div style="font-size:14px;opacity:.85">${D.retailers.length} trgovcev · ${plural(D.offers.length, PON)}</div>
      <h1>Kje je ta teden najceneje?</h1>
      <form class="k-search" data-search><input name="q" placeholder="Kaj rabiš? mleko, kava, piščanec …" aria-label="Iskanje izdelkov"><button class="btn btn-brand" style="background:var(--color-accent)">Najdi najceneje</button></form>
      <div class="k-pills">Pogosto iščejo: ${["mleko", "kava", "piščanec", "jajca", "olje", "tuna", "banane"].map((q) => `<a href="/iskanje?q=${q}"><button tabindex="-1">${q}</button></a>`).join("")}</div></div></section>
      <div class="wrap k-sec">${catTiles()}</div>
      <div class="wrap"><h2 class="k-t">TOP 20 akcij</h2><p class="k-lead">Popust računamo samo, kadar je v letaku navedena redna ali prejšnja cena.</p>
      ${browser("/", s, s.pogled === "primerjalnik" ? D.offers : sortO(l, s.razvrsti).slice(0, 20), { retailers: false })}
      <p style="margin-top:16px"><a class="btn btn-ghost card" href="/akcije">Vse aktualne akcije</a></p></div>`;
  },
  akcije: (s) => `<div class="wrap k-sec"><h1 class="k-t">Aktualne akcije</h1><p class="k-lead">Vse ponudbe iz trenutno veljavnih letakov.</p>${browser("/akcije", s, D.offers, { cheapest: true })}</div>`,
  "top-20": (s) => {
    const k = s.razvrsti || "popust";
    const el = D.offers.filter((o) => k === "popust" ? o.calc.discountPct != null : k === "prihranek" ? o.calc.savings != null : o.calc.unitPrice != null && o.calc.unitLabel !== "kos");
    return `<div class="wrap k-sec"><h1 class="k-t">TOP 20</h1><p class="k-lead">Najboljše akcije tedna, razvrščene po izbranem merilu.</p>${browser("/top-20", s, sortO(el, k).slice(0, 20), { retailers: false })}</div>`;
  },
  trgovine: (s, slug) => {
    if (slug) { const r = D.retailers.find((x) => x.slug === slug); const l = D.offers.filter((o) => o.retailer_slug === slug);
      return `<div class="wrap k-sec"><h1 class="k-t">${esc(r.name)}</h1><p class="k-lead">${plural(l.length, PON)} · <a class="underline" href="${esc(r.source_url)}" target="_blank" rel="noopener">uradni letaki trgovca</a></p>${browser("/trgovine/" + slug, s, l, { retailers: false })}</div>`; }
    return `<div class="wrap k-sec"><h1 class="k-t">Trgovine</h1><p class="k-lead">Akcije vseh sedmih trgovcev iz njihovih digitalnih letakov.</p><div class="k-cats">${D.retailers.map((r) => { const l = D.offers.filter((o) => o.retailer_slug === r.slug);
      return `<a class="card" style="padding:14px" href="/trgovine/${r.slug}"><div style="font-weight:800;font-size:18px">${esc(r.name)}</div><div class="k-small">${plural(l.length, PON)}</div></a>`; }).join("")}</div></div>`;
  },
  kategorije: (s, slug) => {
    if (!slug) return `<div class="wrap k-sec"><h1 class="k-t">Kategorije</h1><p class="k-lead">12 kategorij živil.</p>${catTiles()}</div>`;
    const c = D.cats.find((x) => x.slug === slug); const l = D.offers.filter((o) => o.category_slug === slug);
    return `<div class="wrap k-sec">${catTiles(slug)}<h1 class="k-t" style="margin-top:24px">${esc(c.name)}</h1><p class="k-lead">${plural(l.length, PON)}</p>${browser("/kategorije/" + slug, s, l, { cheapest: true })}</div>`;
  },
  primerjava: (s) => {
    const rows = brandVsOwn(D.offers);
    return `<div class="wrap k-sec"><h1 class="k-t">Primerjava cen</h1><p class="k-lead">Izdelki, ki so v akciji v vsaj dveh trgovinah. »Enak izdelek« pomeni isto kodo EAN ali isto znamko, naziv in količino. »Podobni izdelki« so primerljivi izdelki različnih znamk, tudi lastnih blagovnih znamk, zato jih primerjamo po ceni na kilogram ali liter. Z gumbom + izdelek dodate na seznam za nakup.</p>
      ${browser("/primerjava", { pogled: "primerjalnik", ...s }, D.offers)}
      <h2 class="k-t" style="margin-top:36px">Blagovna ali lastna znamka</h2><p class="k-lead">Za vsak primerljiv izdelek najcenejša blagovna znamka in najcenejša lastna znamka trgovca v akciji, po ceni na enoto.</p>
      <div class="card k-scroll"><table class="tbl"><thead><tr><th>Izdelek</th><th>Najcenejša blagovna znamka</th><th>Najcenejša lastna znamka</th><th>Razlika na enoto</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td style="font-weight:600">${esc(r.title)}</td>${[r.b, r.p].map((o) => `<td><div class="k-cell"><a href="/letak/${o.flyer_id}/${o.page_no}/${o.id}" style="font-weight:600">${esc(dname(o))}</a>${plusBtn(o)}</div><span class="k-small" style="display:block;font-size:12px">${esc(o.retailer_name)} · ${eur(o.promo_price)}</span><b class="num">${unitP(o)}</b></td>`).join("")}
        <td class="num" style="font-weight:800">${r.diff > 0 ? `<span class="k-off">lastna ${r.diff} % cenejša</span>` : r.diff < 0 ? `<span class="text-brand">blagovna ${-r.diff} % cenejša</span>` : "enaka cena"}</td></tr>`).join("")}
      </tbody></table></div></div>`;
  },
  izdelek: (s, id) => {
    const any = D.offers.find((o) => String(o.product_id) === id); if (!any) return P[""](s);
    const exact = D.offers.filter((o) => o.product_id === any.product_id).sort((a, b) => uval(a) - uval(b));
    const sim = D.offers.filter((o) => o.group_id && o.group_id === any.group_id && o.product_id !== any.product_id).sort((a, b) => uval(a) - uval(b));
    const best = exact[0];
    const rows = (l) => `<div class="card k-list">${l.map((o) => `<div class="k-li"><span class="k-thumb">${img(o.image)}</span><div style="flex:1;min-width:0"><div class="k-store" style="margin:0">${esc(o.retailer_name)}</div><div style="font-weight:600">${esc(dname(o))}${o.private_label ? ` <span class="k-tag own">lastna znamka</span>` : ""}</div><div class="k-small" style="font-size:12px">${esc(qty(o))} · do ${dte(o.valid_to)} · <a class="k-src" href="/letak/${o.flyer_id}/${o.page_no}/${o.id}">letak, str. ${o.page_no}</a></div></div><div class="num" style="text-align:right"><div style="font-weight:800">${eur(o.promo_price)}</div><div class="k-small" style="font-size:12px">${unitP(o)}</div></div>${plusBtn(o)}</div>`).join("")}</div>`;
    return `<div class="wrap k-sec"><div class="k-small"><a href="/akcije">Akcije</a> › ${esc(dname(best))}</div><h1 class="k-t" style="margin-top:8px">${esc(dname(best))}</h1>
      <div class="card" style="padding:16px;display:flex;flex-wrap:wrap;gap:16px;margin-block:16px"><div class="k-img" style="width:180px">${img(best.image)}</div><div><div class="k-small">Najceneje ta teden</div><div class="k-store" style="margin:0">${esc(best.retailer_name)}</div><div style="font-size:36px;font-weight:800;color:var(--color-brand)" class="num">${unitP(best) || eur(best.promo_price)}</div><div style="font-size:14px">${esc(qty(best))} · ${eur(best.promo_price)} · do ${dte(best.valid_to)}</div>${best.ean ? `<div class="k-small" style="font-size:12px">EAN ${esc(best.ean)}</div>` : ""}${addBtn(best)}</div></div>
      <h2 class="k-t" style="font-size:20px;margin-top:20px">Ta teden po trgovinah</h2>${rows(exact)}
      ${sim.length ? `<h2 class="k-t" style="font-size:20px;margin-top:24px">Podobni izdelki drugih znamk</h2>${rows(sim)}` : ""}
      <h2 class="k-t" style="font-size:20px;margin-top:24px">Gibanje cene</h2>${(D.history[best.product_id] || []).length >= 2 ? `<div class="card" style="padding:14px">${chart(D.history[best.product_id], 700, 220)}</div>` : `<p class="k-small">Za graf potrebujemo podatke vsaj dveh tednov.</p>`}</div>`;
  },
  letak: (s, fid, page, oid) => {
    const l = D.offers.filter((o) => String(o.flyer_id) === fid && String(o.page_no) === page); if (!l.length) return P[""](s);
    const f = l[0];
    return `<div class="wrap k-sec k-two"><div class="card k-flyer" style="overflow:hidden">${img(f.page, "Stran letaka")}${l.filter((o) => o.bbox).map((o) => `<a href="/letak/${fid}/${page}/${o.id}" class="box" title="${esc(o.name)}" style="left:${o.bbox.x * 100}%;top:${o.bbox.y * 100}%;width:${o.bbox.w * 100}%;height:${o.bbox.h * 100}%;${String(o.id) === oid ? "" : "border-color:transparent;background:none"}"></a>`).join("")}</div>
      <div><div class="k-store" style="margin:0">${esc(f.retailer_name)}</div><h1 class="k-t" style="font-size:26px">${esc(f.flyer_title)}, stran ${esc(page)}</h1><div class="k-small">Velja do ${dte(f.valid_to)} · Izvirni letak: <a class="underline" href="${esc(f.flyer_url)}" target="_blank" rel="noopener">${esc(new URL(f.flyer_url).host)}</a></div>
      <div class="card k-list" style="margin-top:12px">${l.map((o) => `<div class="k-li" style="${String(o.id) === oid ? "background:var(--color-accent-soft)" : ""}"><a href="/letak/${fid}/${page}/${o.id}" style="flex:1">${esc(dname(o))}</a><b class="num">${eur(o.promo_price)}</b>${plusBtn(o)}</div>`).join("")}</div></div></div>`;
  },
  iskanje: (s) => {
    const q = (s.q || "").trim().toLowerCase();
    const norm = (t) => (t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const l = q ? D.offers.filter((o) => [o.name, o.brand, o.generic].some((t) => norm(t).includes(norm(q)))) : [];
    return `<div class="wrap k-sec"><h1 class="k-t">Iskanje</h1><form class="k-search" data-search style="margin-bottom:16px"><input class="field" name="q" value="${esc(s.q || "")}" placeholder="Kaj iščete?" aria-label="Iskanje"><button class="btn btn-brand">Išči</button></form>
      ${q ? `<p class="k-lead">${plural(l.length, ["zadetek", "zadetka", "zadetki", "zadetkov"])} za »${esc(s.q)}«</p>${browser("/iskanje", s, l, { cheapest: true })}` : `<p class="k-lead">Vpišite izdelek, na primer mleko ali kava.</p>`}</div>`;
  },
  "gibanje-cen": () => {
    const rows = D.offers.reduce((m, o) => (o.product_id && (D.history[o.product_id] || []).length >= 2 && !m.some((x) => x.product_id === o.product_id) ? [...m, o] : m), []);
    return `<div class="wrap k-sec"><h1 class="k-t">Gibanje cen</h1><p class="k-lead">Najnižja akcijska cena na kilogram ali liter po tednih, za izdelke, ki so ta teden v akciji, v zadnjih 8 tednih. Rednih cen v trgovinah ne poznamo, zato gre samo za akcijske cene iz letakov.</p>
      ${rows.length ? `<div class="k-grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr))">${rows.map((o) => `<a class="card" style="padding:14px" href="/izdelek/${o.product_id}"><div style="font-weight:700">${esc(dname(o))}</div>${chart(D.history[o.product_id], 300, 140)}</a>`).join("")}</div>`
        : `<div class="card k-empty text-muted">Za graf potrebujemo podatke vsaj dveh tednov. Prikaz se napolni po drugem tednu zajemanja letakov.</div>`}</div>`;
  },
  "kako-primerjamo": () => `<div class="wrap k-sec" style="max-width:820px"><h1 class="k-t">Kako primerjamo</h1><div style="display:flex;flex-direction:column;gap:12px">
    <p><b>Viri.</b> Podatke jemljemo izključno iz uradnih digitalnih letakov trgovcev (${D.retailers.map((r) => esc(r.name)).join(", ")}). Upoštevamo pravila robots.txt in letake prenesemo enkrat dnevno ob 6.00.</p>
    <p><b>Prepoznavanje.</b> Besedilo letaka preberemo neposredno iz PDF-ja trgovca, pri letakih brez besedila pa z odprtokodnim OCR (Tesseract). Program iz besedila in položaja na strani prepozna ceno, redno ceno, popust, količino, akcije 2 + 1 in pogoje ter vsaki ponudbi pripiše oceno zaupanja. Ponudbe z nizko oceno pred objavo pregleda administrator.</p>
    <p><b>Popust.</b> Odstotek popusta izračunamo samo, kadar je v letaku navedena redna ali prejšnja cena. Pri akcijah 2 + 1 popust izračunamo iz cene na kos.</p>
    <p><b>Cena na enoto.</b> Izdelke primerjamo po ceni na kilogram, liter ali kos. Pri akcijah N + M upoštevamo ceno na kos ob nakupu celotne količine.</p>
    <p><b>Enaki in podobni izdelki.</b> Enak izdelek prepoznamo po kodi EAN ali po isti znamki, nazivu in količini. Izdelke različnih znamk prikažemo ločeno kot podobne.</p>
    <p><b>Blagovne in lastne znamke.</b> Lastna blagovna znamka je znamka, ki jo trgovec prodaja samo pri sebi. V primerjavi cen lahko izberete samo blagovne ali samo lastne znamke, preglednica »Blagovna ali lastna znamka« pa pokaže razliko v ceni.</p>
    <p><b>Sledljivost.</b> Pri vsaki ponudbi je povezava na stran letaka, kjer smo jo našli. Strani letakov hranimo 14 dni po izteku.</p></div></div>`,
  zasebnost: () => `<div class="wrap k-sec" style="max-width:820px"><h1 class="k-t">Zasebnost</h1><div style="display:flex;flex-direction:column;gap:12px">
    <p>Stran ne zbira osebnih podatkov obiskovalcev in ne uporablja piškotkov za sledenje ali oglaševanje.</p>
    <p>»Seznam za nakup« je shranjen samo v vašem brskalniku (localStorage) in ga ne pošiljamo na strežnik. Izbrišete ga s praznjenjem seznama ali podatkov brskalnika.</p>
    <p>Iskanje poteka v vašem brskalniku, iskalnih nizov ne shranjujemo.</p>
    <p>Za administracijo se uporabljajo prijavni piškotki, ki so nujni za delovanje in veljajo samo za administratorje.</p></div></div>`,
  seznam: () => `<div class="wrap k-sec" style="max-width:820px"><h1 class="k-t">Seznam za nakup</h1><p class="k-lead">Izdelki so razporejeni po trgovinah. Ko izdelek kupite, ga obkljukajte. Seznam je shranjen samo v tem brskalniku.</p><div id="list">${listView()}</div></div>`,
};

function listView() {
  const items = getL().map((x) => ({ ...x, o: D.offers.find((o) => o.id === x.id) })).filter((x) => x.o);
  if (!items.length) return `<div class="card k-empty"><p style="font-weight:600;margin:0">Seznam za nakup je prazen.</p><p class="k-small">Pri akciji tapnite »+ Na seznam za nakup« ali »+« v primerjavi cen. Tu jih vidite po trgovinah in jih v trgovini obkljukate.</p><div class="k-row" style="justify-content:center"><a class="btn btn-brand" href="/akcije">Na akcije</a><a class="btn card" href="/primerjava">Primerjava cen</a></div></div>`;
  const cnt = (x) => x.count || 1, sum = (l) => l.reduce((s, x) => s + x.o.promo_price * cnt(x), 0);
  const open = items.filter((x) => !x.done);
  const save = open.reduce((s, x) => s + (x.o.calc.discountSource === "regular" ? x.o.calc.savings || 0 : 0) * cnt(x), 0);
  const stores = [...new Set(items.map((x) => x.o.retailer_name))].sort((a, b) => { const left = (s) => items.some((x) => x.o.retailer_name === s && !x.done) ? 1 : 0; return left(b) - left(a) || a.localeCompare(b, "sl"); });
  return `<div style="display:flex;flex-direction:column;gap:14px">
    <div class="card k-sum"><div><div class="k-small" style="font-size:12px">Izdelkov še za nakup</div><div class="k-big num">${open.length}</div></div><div><div class="k-small" style="font-size:12px">Trgovine</div><div class="k-big num">${new Set(open.map((x) => x.o.retailer_name)).size}</div></div><div><div class="k-small" style="font-size:12px">Skupaj za plačilo</div><div class="k-big num text-brand">${eur(sum(open))}</div></div><div><div class="k-small" style="font-size:12px">Prihranek po letakih</div><div class="k-big num k-off">${save > 0 ? eur(save) : "–"}</div></div></div>
    ${stores.map((st) => { const l = items.filter((x) => x.o.retailer_name === st).sort((a, b) => Number(!!a.done) - Number(!!b.done)); const left = l.filter((x) => !x.done);
      return `<section class="card" style="overflow:hidden"><h2 class="k-shead ${left.length ? "" : "done"}" style="margin:0"><span style="font-weight:800;font-size:18px">${esc(st)}</span><span style="font-size:14px;font-weight:400;opacity:.9">${l.length - left.length} od ${l.length} kupljeno</span><span class="num" style="margin-left:auto;font-weight:800">${eur(sum(left))}</span></h2>
      ${l.map((x) => { const o = x.o, exp = o.valid_to && String(o.valid_to).slice(0, 10) < today;
        return `<div class="k-item ${x.done ? "done" : ""}"><label class="k-chk"><input type="checkbox" data-done="${o.id}" ${x.done ? "checked" : ""} aria-label="Kupljeno: ${esc(dname(o))}"></label>
        <div class="k-ibody"><div class="k-name"><div class="k-name" style="font-weight:600;line-height:1.3">${esc(dname(o))}</div><div class="k-small" style="font-size:12px">${esc(qty(o))}${exp ? ` · <b class="text-red-700">akcija je potekla</b>` : ""} · <a class="underline" href="/letak/${o.flyer_id}/${o.page_no}/${o.id}">v letaku</a></div></div>
        <div class="k-ctl">${x.done ? "" : `<div class="k-step" role="group" aria-label="Količina"><button data-cnt="${o.id}" data-d="-1" aria-label="Manj">−</button><span class="num" style="width:24px;text-align:center;font-weight:600">${cnt(x)}</span><button data-cnt="${o.id}" data-d="1" aria-label="Več">+</button></div>`}
        <span class="num" style="font-weight:700;width:70px;text-align:right;${x.done ? "color:var(--color-muted)" : ""}">${eur(o.promo_price * cnt(x))}</span><button data-rm="${o.id}" aria-label="Odstrani" style="width:36px;height:36px;font-size:20px;color:var(--color-muted)">×</button></div></div></div>`; }).join("")}</section>`; }).join("")}
    <div class="k-row"><button class="btn card" data-clear-done ${open.length === items.length ? "disabled" : ""}>Odstrani kupljene</button><span id="clr"><button class="btn card" data-clear>Počisti seznam</button></span></div></div>`;
}

/* ---------- usmerjanje ---------- */
const NAV = [["/", "Domov"], ["/akcije", "Akcije"], ["/top-20", "TOP 20"], ["/trgovine", "Trgovine"], ["/kategorije", "Kategorije"], ["/primerjava", "Primerjava cen"], ["/gibanje-cen", "Gibanje cen"], ["/seznam", "Seznam za nakup"]];
function navCount() { const n = getL().filter((x) => !x.done).length; const el = document.getElementById("cnt"); if (el) el.textContent = n || ""; if (el) el.hidden = !n; }
function route() {
  const p = location.pathname, qs = location.search.slice(1);
  const parts = p.split("/").filter(Boolean);
  const s = Object.fromEntries(new URLSearchParams(qs || ""));
  const page = P[parts[0] || ""] || P[""];
  $("#nav").innerHTML = NAV.map(([href, t]) => `<a href="${href}" class="${("/" + (parts[0] || "")) === href ? "on" : ""}">${t}${href === "/seznam" ? `<span class="k-count" id="cnt"></span>` : ""}</a>`).join("");
  $("#app").innerHTML = page(s, ...parts.slice(1));
  const h1 = $("#app h1");
  document.title = (parts[0] && h1 ? h1.textContent + " · " : "") + "Akcije na dlani";
  navCount();
}
function rerender() { const y = scrollY; route(); scrollTo(0, y); }

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-add],[data-cnt],[data-rm],[data-clear-done],[data-clear],[data-yes],[data-no]");
  if (!t) return;
  e.preventDefault();
  if (t.dataset.add) { toggle(+t.dataset.add); return rerender(); }
  const l = getL();
  if (t.dataset.cnt) setL(l.map((x) => x.id === +t.dataset.cnt ? { ...x, count: Math.min(99, Math.max(1, (x.count || 1) + +t.dataset.d)) } : x));
  else if (t.dataset.rm) setL(l.filter((x) => x.id !== +t.dataset.rm));
  else if ("clearDone" in t.dataset) setL(l.filter((x) => !x.done));
  else if ("clear" in t.dataset) { $("#clr").innerHTML = `Res izbrišem cel seznam? <button class="btn card text-red-700" data-yes>Da, izbriši</button> <button class="btn card" data-no>Prekliči</button>`; return; }
  else if ("yes" in t.dataset) setL([]);
  rerender();
});
document.addEventListener("change", (e) => {
  const t = e.target.closest("[data-done]"); if (!t) return;
  setL(getL().map((x) => x.id === +t.dataset.done ? { ...x, done: t.checked } : x)); rerender();
});
document.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-search]")) return;
  e.preventDefault(); const q = new FormData(e.target).get("q"); go("/iskanje?q=" + encodeURIComponent(q || ""));
});
function go(url) { history.pushState(null, "", url); route(); scrollTo(0, 0); }
addEventListener("popstate", route);
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href^='/']");
  if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.button || a.getAttribute("href").startsWith("/admin")) return;
  e.preventDefault(); go(a.getAttribute("href"));
});

fetch("/podatki/akcije.json", { cache: "no-cache" }).then((r) => r.json()).then((d) => {
  D = d;
  $("#demo").hidden = !d.demo;
  const g = new Date(d.generated); $("#gen").textContent = `Podatki osveženi ${g.getDate()}. ${g.getMonth() + 1}. ${g.getFullYear()} ob ${String(g.getHours()).padStart(2, "0")}.${String(g.getMinutes()).padStart(2, "0")}.`;
  route();
})
  .catch(() => { $("#app").innerHTML = `<div class="wrap k-sec">Podatkov ni bilo mogoče naložiti.</div>`; });
}
