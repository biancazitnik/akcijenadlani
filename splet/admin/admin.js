/* Administracija: prijava, pregled in urejanje ponudb, letaki, viri, kategorije, zgodovina, napake.
   Pogovarja se z Workerjem na /api/admin/*. Spremembe se na javni strani pokažejo ob naslednji objavi (do ene ure). */
(() => {
  "use strict";
  const $app = document.getElementById("app");
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const d10 = (v) => (v ? String(v).slice(0, 10) : "");
  const dt = (v) => (v ? new Date(v).toLocaleString("sl-SI") : "");
  const eur = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString("sl-SI", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €");
  const img = (p) => (p ? `/api/admin/slika?p=${encodeURIComponent(p)}` : "");
  const STATUS = { detected: "zaznan", downloaded: "prenesen", split: "razdeljen", processing: "v obdelavi", review: "v pregledu", published: "objavljen", failed: "napaka", archived: "arhiviran",
    pending_review: "v pregledu", approved: "potrjen", rejected: "zavrnjen" };
  let me = null, cats = null;

  class AuthError extends Error {}
  async function api(path, body) {
    const init = body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json", "x-adn": "1" }, body: JSON.stringify(body) };
    const r = await fetch(`/api/admin/${path}`, { credentials: "same-origin", ...init });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && path !== "prijava") throw new AuthError();
    if (!r.ok) throw new Error(j.error || `Napaka ${r.status}`);
    return j;
  }

  function toast(text, bad) {
    const el = document.createElement("div");
    el.className = "a-msg" + (bad ? " bad" : "");
    el.textContent = text;
    document.body.append(el);
    setTimeout(() => el.remove(), 3500);
  }

  const NAV = [["", "Pregled"], ["pregled", "Ponudbe v pregledu"], ["letaki", "Letaki"], ["viri", "Viri"], ["kategorije", "Kategorije"], ["zgodovina", "Zgodovina sprememb"], ["napake", "Napake"]];
  function nav(route) {
    document.getElementById("bar").hidden = !me;
    if (!me) return;
    document.getElementById("nav").innerHTML = NAV.map(([h, l]) => `<a href="#/${h}" class="${route === h ? "on" : ""}">${l}</a>`).join("")
      + `<a href="/api/admin/izvoz" class="text-brand">Izvoz (CSV za Excel)</a><a href="/">Javna stran</a>`
      + `<span style="margin-left:auto" class="text-muted">${esc(me.email)} (${me.role === "admin" ? "administrator" : "urednik"}) <button class="btn btn-ghost" id="odjava" style="padding:4px 10px">Odjava</button></span>`;
    document.getElementById("odjava").onclick = async () => { await api("odjava", {}); me = null; render(); };
  }

  function loginView(err) {
    document.getElementById("bar").hidden = true;
    $app.innerHTML = `<form class="card a-login" id="f"><h1 class="a-h1">Prijava</h1>
      <label class="a-small" style="font-weight:600">E-naslov<input class="field" name="email" type="email" autocomplete="username" required></label><br>
      <label class="a-small" style="font-weight:600">Geslo<input class="field" name="geslo" type="password" autocomplete="current-password" required></label><br>
      <p class="a-err a-small" id="e">${esc(err || "")}</p><button class="btn btn-brand">Prijava</button></form>`;
    document.getElementById("f").onsubmit = async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      try { me = await api("prijava", { email: fd.get("email"), geslo: fd.get("geslo") }); render(); }
      catch (e) { document.getElementById("e").textContent = e.message; }
    };
  }

  // ---------- pogledi ----------
  async function home() {
    const { retailers, counts } = await api("povzetek");
    const pending = counts.publish_requested && (!counts.published_at || new Date(counts.publish_requested) > new Date(counts.published_at));
    return `<div class="a-row" style="justify-content:space-between"><h1 class="a-h1">Administracija</h1>
        <div class="a-row"><button class="btn btn-ghost" data-act="objavi">Objavi stran zdaj</button><button class="btn btn-brand" data-act="zajem">Preveri vse vire zdaj</button></div></div>
      <p class="text-muted a-small">Zadnja objava javne strani: ${counts.published_at ? dt(counts.published_at) : "še ni bila"}${pending ? " · <b>spremembe čakajo na objavo</b> (v naslednji uri)" : ""}.
        Zajem in objava tečeta vsak dan ob 6.00, opravila iz administracije pa v naslednji uri.</p>
      <div class="a-grid4" style="margin:12px 0 20px">
        <a class="card a-stat" href="#/pregled">Ponudbe v pregledu<b>${counts.review}</b></a>
        <a class="card a-stat" href="/akcije">Objavljene ponudbe<b>${counts.live}</b></a>
        <a class="card a-stat" href="#/letaki">Opravila v vrsti<b>${counts.jobs}</b></a>
        <a class="card a-stat" href="#/napake">Napake (7 dni)<b>${counts.errors}</b></a>
      </div>
      <div class="card" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Trgovec</th><th>Zadnje preverjanje</th><th>Zadnji letak</th><th>Status</th><th></th></tr></thead><tbody>
      ${retailers.map((r) => `<tr><td><b>${esc(r.name)}</b>${r.enabled ? "" : ' <span class="text-muted a-small">(izklopljen)</span>'}</td>
        <td class="a-small">${r.last_run ? `${dt(r.last_run.started_at)}<br><span class="text-muted">${esc(r.last_run.status)}, novih ${r.last_run.flyers_new ?? 0}${r.last_run.message ? ", " + esc(r.last_run.message) : ""}</span>` : '<span class="text-muted">še ni bilo</span>'}</td>
        <td class="a-small">${r.last_flyer ? `<a href="#/letak/${r.last_flyer.id}" style="text-decoration:underline">${esc(r.last_flyer.title || "Letak")} (${d10(r.last_flyer.valid_from) || "?"} – ${d10(r.last_flyer.valid_to) || "?"})</a>` : "—"}</td>
        <td class="a-small">${r.last_flyer ? `<span class="${r.last_flyer.status === "failed" ? "a-err" : ""}">${STATUS[r.last_flyer.status] || r.last_flyer.status}</span>${r.last_flyer.error ? `<div class="a-err">${esc(r.last_flyer.error)}</div>` : ""}` : "—"}</td>
        <td><button class="btn btn-ghost a-small" data-act="zajem" data-retailer="${esc(r.slug)}">Sproži zajem</button></td></tr>`).join("")}
      </tbody></table></div>`;
  }

  function offerForm(o) {
    const v = (k) => esc(o[k] ?? "");
    const F = (k, l, t = "text", wide) => `<label class="${wide ? "a-wide" : ""}">${l}<input class="field" name="${k}" type="${t}" ${t === "number" ? 'step="any"' : ""} value="${t === "date" ? d10(o[k]) : v(k)}"></label>`;
    const C = (k, l) => `<label class="chk"><input type="checkbox" name="${k}" ${o[k] ? "checked" : ""}>${l}</label>`;
    return `<form class="a-form" data-offer="${o.id}">
      <label style="grid-column:span 2">Naziv<input class="field" name="name" value="${v("name")}" required></label>${F("brand", "Znamka")}
      <label>Kategorija<select class="field" name="category_id"><option value="">—</option>${cats.map((c) => `<option value="${c.id}" ${String(c.id) === String(o.category_id) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      ${F("promo_price", "Akcijska cena €", "number")}${F("regular_price", "Redna/prejšnja cena €", "number")}${F("published_discount_pct", "Objavljen popust %", "number")}${F("quantity", "Količina", "number")}
      <label>Enota<select class="field" name="unit">${["", "g", "kg", "ml", "l", "kos"].map((u) => `<option value="${u}" ${u === (o.unit || "") ? "selected" : ""}>${u || "—"}</option>`).join("")}</select></label>
      ${F("pack_count", "Kosov v pakiranju", "number")}${F("multi_buy_pay", "Akcija: plačaš", "number")}${F("multi_buy_get", "Akcija: dobiš", "number")}
      ${F("valid_from", "Velja od", "date")}${F("valid_to", "Velja do", "date")}${F("limited_qty", "Omejena količina")}${F("conditions_text", "Drugi pogoji")}
      <div class="a-wide a-row" style="gap:16px">${C("regular_price_reliable", "Redna cena je navedena v letaku")}${C("loyalty_card", "S kartico zvestobe")}${C("weekend_only", "Vikend akcija")}${C("private_label", "Lastna blagovna znamka trgovca")}</div>
      <div class="a-wide a-row"><button class="btn btn-brand" value="published">Potrdi in objavi</button><button class="btn btn-ghost" value="">Shrani</button><button class="btn btn-ghost a-err" value="rejected">Zavrni</button>
        <span class="text-muted a-small">Status: ${STATUS[o.status] || esc(o.status)}</span></div>
    </form>`;
  }

  const pageBox = (o) => `<div class="a-page">${o.page_image ? `<img src="${img(o.page_image)}" alt="">` : '<p class="text-muted a-small" style="padding:12px">Slika strani ni več shranjena.</p>'}
    ${o.bbox && o.page_image ? `<div class="a-box" style="left:${o.bbox.x * 100}%;top:${o.bbox.y * 100}%;width:${o.bbox.w * 100}%;height:${o.bbox.h * 100}%"></div>` : ""}</div>`;

  async function review() {
    const rows = await api("pregled");
    return `<h1 class="a-h1">Ponudbe v pregledu</h1>
      <p class="text-muted a-small">Ponudbe z nizko oceno zaupanja, najprej najmanj zanesljive. Primerjajte z letakom, popravite in potrdite.</p>
      ${rows.length ? "" : '<p class="card" style="padding:24px">Ni ponudb za pregled.</p>'}
      ${rows.map((o) => `<div class="card a-rev"><div>${pageBox(o)}
          ${o.image_path ? `<img class="a-thumb" style="width:96px;height:96px;margin-top:8px" src="${img(o.image_path)}" alt="Izrez izdelka">` : ""}
          <div class="a-small">${esc(o.retailer)}, ${esc(o.flyer_title)}, <a style="text-decoration:underline" href="#/letak/${o.flyer_id}?stran=${o.page_no}">str. ${o.page_no}</a></div>
          <div class="a-small ${o.confidence < 0.5 ? "a-err" : "text-accent"}"><b>Zaupanje ${Math.round(o.confidence * 100)} %</b></div>
          ${o.raw && o.raw.notes ? `<div class="a-small text-muted">${esc(o.raw.notes)}</div>` : ""}</div>
        ${offerForm(o)}</div>`).join("")}`;
  }

  async function offer(id) {
    const o = await api(`ponudba/${id}`);
    return `<p class="a-small"><a href="#/letak/${o.flyer_id}?stran=${o.page_no}" style="text-decoration:underline">← ${esc(o.retailer)}, ${esc(o.flyer_title)}, str. ${o.page_no}</a></p>
      <h1 class="a-h1">Uredi ponudbo</h1><div class="card a-rev"><div>${pageBox(o)}<div class="a-small">Zaupanje ${Math.round(o.confidence * 100)} %</div></div>${offerForm(o)}</div>`;
  }

  async function flyers() {
    const rows = await api("letaki");
    return `<h1 class="a-h1">Letaki</h1><div class="card" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Trgovec</th><th>Letak</th><th>Velja</th><th>Status</th><th>Ponudbe</th><th>Zaznan</th></tr></thead><tbody>
      ${rows.map((f) => `<tr><td>${esc(f.retailer)}</td><td><a href="#/letak/${f.id}" style="text-decoration:underline">${esc(f.title || "Letak #" + f.id)}</a><div class="a-small text-muted">${esc(f.format)} · ${f.page_count ?? "?"} str.</div></td>
        <td class="a-small">${d10(f.valid_from) || "?"} – ${d10(f.valid_to) || "?"}</td><td class="a-small ${f.status === "failed" ? "a-err" : ""}">${STATUS[f.status] || f.status}${f.error ? `<div class="a-err">${esc(f.error)}</div>` : ""}</td>
        <td class="a-small">${f.offers}${f.review ? ` (${f.review} v pregledu)` : ""}</td><td class="a-small">${dt(f.detected_at)}</td></tr>`).join("") || '<tr><td colspan="6" class="text-muted">Še ni letakov.</td></tr>'}
      </tbody></table></div>`;
  }

  async function flyer(id, q) {
    const { flyer: f, pages, offers } = await api(`letak/${id}`);
    const sel = Number(q.get("stran") || pages[0]?.page_no || 1);
    const p = pages.find((x) => x.page_no === sel);
    const list = p ? offers.filter((o) => String(o.page_id) === String(p.id)) : [];
    const approvable = list.filter((o) => o.status === "pending_review" || o.status === "approved").map((o) => o.id);
    return `<div class="a-row" style="justify-content:space-between;align-items:flex-end"><div>
        <div class="text-muted a-small">${esc(f.retailer)} · ${esc(f.format)} · status: ${STATUS[f.status] || f.status}</div>
        <h1 class="a-h1" style="margin:0">${esc(f.title || "Letak #" + f.id)}</h1>
        <div class="a-small">Velja ${d10(f.valid_from) || "?"} – ${d10(f.valid_to) || "?"} · vir: <a style="text-decoration:underline" href="${esc(f.source_url)}" rel="noopener" target="_blank">${esc(f.source_url)}</a></div>
        <div class="a-small text-muted" style="font-family:monospace">SHA-256 ${esc(String(f.content_hash).slice(0, 16))}…</div>${f.error ? `<p class="a-err a-small">${esc(f.error)}</p>` : ""}</div>
        <button class="btn btn-ghost" data-act="obdelaj" data-flyer="${f.id}">Ponovno obdelaj celoten letak</button></div>
      <div class="a-row" style="margin:12px 0;gap:4px">${pages.map((x) => `<a class="chip ${x.page_no === sel ? "on" : ""}" style="${x.status === "failed" ? "border-color:#b91c1c" : ""}" href="#/letak/${f.id}?stran=${x.page_no}">${x.page_no} <span class="a-small" style="opacity:.7">${x.offers}</span></a>`).join("")}</div>
      ${p ? `<div class="a-split"><div class="card" style="padding:8px">${p.image_path ? `<img src="${img(p.image_path)}" alt="Stran ${p.page_no}" style="width:100%;height:auto">` : '<p class="text-muted a-small">Slika strani je bila po izteku letaka izbrisana.</p>'}</div>
        <div><div class="a-row" style="margin-bottom:8px"><span class="a-small">Status strani: <b>${esc(p.status)}</b></span>${p.error ? `<span class="a-small a-err">${esc(p.error)}</span>` : ""}
          <button class="btn btn-ghost a-small" data-act="obdelaj" data-flyer="${f.id}" data-page="${p.id}">Ponovno obdelaj stran</button>
          ${approvable.length ? `<button class="btn btn-brand a-small" data-act="objavi-vse" data-ids="${approvable.join(",")}">Objavi vse na strani (${approvable.length})</button>` : ""}</div>
          <div class="card">${list.map((o) => `<div class="a-row" style="padding:10px;border-bottom:1px solid #e3e7e1">${o.image_path ? `<img class="a-thumb" src="${img(o.image_path)}" alt="">` : ""}
            <div style="flex:1"><b>${esc([o.brand, o.name].filter(Boolean).join(" "))}</b> · ${eur(o.promo_price)} ${o.regular_price ? `<s class="text-muted">${eur(o.regular_price)}</s>` : ""}
            <div class="a-small text-muted">zaupanje ${Math.round(o.confidence * 100)} % · ${STATUS[o.status] || o.status}</div></div><a href="#/ponudba/${o.id}" style="text-decoration:underline">Uredi</a></div>`).join("") || '<p class="a-small text-muted" style="padding:10px">Na tej strani ni prepoznanih izdelkov.</p>'}</div>
          <details class="card" style="padding:12px;margin-top:12px"><summary><b>Prebrano besedilo (PDF ali OCR)</b></summary><pre>${esc(p.ocr_text || "—")}</pre></details>
          <details class="card" style="padding:12px;margin-top:12px"><summary><b>Prebrane ponudbe (JSON)</b></summary><pre>${esc(p.ai_raw ? JSON.stringify(p.ai_raw, null, 2) : "—")}</pre></details>
        </div></div>` : '<p class="text-muted">Letak nima strani.</p>'}`;
  }

  async function sources() {
    const rows = await api("viri");
    const ro = me.role !== "admin";
    return `<h1 class="a-h1">Viri letakov</h1><p class="text-muted a-small">Uradne strani trgovcev, kjer delavec išče nove letake. ${ro ? "Urejanje je dovoljeno samo administratorjem." : ""}</p>
      ${rows.map((r) => `<form class="card a-form" style="padding:16px;margin-bottom:12px" data-vir="${r.id}"><h2 class="a-wide" style="margin:0;font-size:18px">${esc(r.name)}</h2>
        <label class="a-wide">Naslov vira<input class="field" name="source_url" value="${esc(r.source_url)}" ${ro ? "disabled" : ""}></label>
        <label class="a-wide">Nastavitve (JSON)<textarea class="field" name="settings" rows="4" style="font-family:monospace;font-size:12px" ${ro ? "disabled" : ""}>${esc(JSON.stringify(r.settings, null, 2))}</textarea></label>
        <label class="chk"><input type="checkbox" name="enabled" ${r.enabled ? "checked" : ""} ${ro ? "disabled" : ""}>Vklopljen</label>
        ${ro ? "" : '<div class="a-wide"><button class="btn btn-brand">Shrani</button></div>'}</form>`).join("")}`;
  }

  async function categories() {
    const rows = await api("kategorije");
    const ro = me.role !== "admin";
    const row = (c) => `<form class="a-row" data-kat="${c.id ?? ""}" style="padding:8px;border-bottom:1px solid #e3e7e1">
      <input class="field" style="max-width:260px" name="name" value="${esc(c.name ?? "")}" placeholder="Ime" ${ro ? "disabled" : ""}>
      <input class="field" style="max-width:200px" name="slug" value="${esc(c.slug ?? "")}" placeholder="naslov-v-povezavi" ${ro ? "disabled" : ""}>
      <input class="field" style="max-width:80px" name="sort" type="number" value="${esc(c.sort ?? 0)}" ${ro ? "disabled" : ""}>
      ${ro ? "" : `<button class="btn ${c.id ? "btn-ghost" : "btn-brand"}">${c.id ? "Shrani" : "Dodaj"}</button>`}</form>`;
    return `<h1 class="a-h1">Kategorije</h1><div class="card">${rows.map(row).join("")}${ro ? "" : row({})}</div>`;
  }

  async function history() {
    const rows = await api("zgodovina");
    return `<h1 class="a-h1">Zgodovina sprememb</h1><div class="card" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Čas</th><th>Kdo</th><th>Kaj</th><th>Dejanje</th><th>Spremembe</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td class="a-small">${dt(r.at)}</td><td class="a-small">${esc(r.actor)}</td><td class="a-small">${esc(r.entity)} ${esc(r.entity_id)}</td><td class="a-small">${esc(r.action)}</td>
        <td><details><summary class="a-small">prej / potem</summary><pre>${esc(JSON.stringify(r.before))}\n→\n${esc(JSON.stringify(r.after))}</pre></details></td></tr>`).join("") || '<tr><td colspan="5" class="text-muted">Ni sprememb.</td></tr>'}
      </tbody></table></div>`;
  }

  async function errors() {
    const rows = await api("napake");
    return `<h1 class="a-h1">Napake</h1><div class="card" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Čas</th><th>Področje</th><th>Sporočilo</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td class="a-small">${dt(r.at)}</td><td class="a-small">${esc(r.scope)} ${esc(r.ref)}</td><td class="a-small">${esc(r.message)}${r.details ? `<details><summary>podrobnosti</summary><pre>${esc(JSON.stringify(r.details, null, 2))}</pre></details>` : ""}</td></tr>`).join("") || '<tr><td colspan="3" class="text-muted">Ni napak.</td></tr>'}
      </tbody></table></div>`;
  }

  // ---------- dejanja ----------
  $app.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-act]");
    if (!b) return;
    b.disabled = true;
    try {
      const a = b.dataset.act;
      if (a === "zajem") { await api("zajem", { retailer: b.dataset.retailer || null }); toast("Zajem je v vrsti in se zažene v naslednji uri."); }
      if (a === "objavi") { await api("objavi", {}); toast("Javna stran se objavi v naslednji uri."); }
      if (a === "obdelaj") { await api("obdelaj", { flyer_id: b.dataset.flyer, page_id: b.dataset.page || null }); toast("Ponovna obdelava je v vrsti (v naslednji uri)."); }
      if (a === "objavi-vse") { await api("status", { ids: b.dataset.ids.split(","), status: "published" }); toast("Objavljeno. Na javni strani bo v naslednji uri."); }
      render();
    } catch (e) { if (e instanceof AuthError) { me = null; render(); } else toast(e.message, true); }
    finally { b.disabled = false; }
  });

  $app.addEventListener("submit", async (ev) => {
    const f = ev.target;
    ev.preventDefault();
    const fd = new FormData(f);
    const obj = Object.fromEntries(fd.entries());
    f.querySelectorAll("input[type=checkbox]").forEach((c) => { obj[c.name] = c.checked; });
    try {
      if (f.dataset.offer) {
        const status = ev.submitter?.value;
        await api(`ponudba/${f.dataset.offer}`, status ? { ...obj, status } : obj);
        toast(status === "published" ? "Objavljeno. Na javni strani bo v naslednji uri." : status === "rejected" ? "Zavrnjeno." : "Shranjeno.");
        if (location.hash.startsWith("#/pregled")) f.closest(".a-rev")?.remove(); else render();
      } else if (f.dataset.vir) {
        await api(`viri/${f.dataset.vir}`, obj); toast("Vir shranjen.");
      } else if (f.dataset.kat !== undefined) {
        await api("kategorija", { ...obj, id: f.dataset.kat || null }); cats = null; toast("Kategorija shranjena."); render();
      }
    } catch (e) { if (e instanceof AuthError) { me = null; render(); } else toast(e.message, true); }
  });

  async function render() {
    const [path, qs] = location.hash.replace(/^#\/?/, "").split("?");
    const q = new URLSearchParams(qs || "");
    const [route, id] = path.split("/");
    try {
      if (!me) me = await api("seja");
      if (!cats) cats = await api("kategorije");
      nav(route === "letak" ? "letaki" : route === "ponudba" ? "pregled" : route);
      const views = { "": home, pregled: review, letaki: flyers, viri: sources, kategorije: categories, zgodovina: history, napake: errors };
      $app.innerHTML = route === "letak" ? await flyer(id, q) : route === "ponudba" ? await offer(id) : await (views[route] || home)();
    } catch (e) {
      if (e instanceof AuthError) { me = null; loginView(); }
      else $app.innerHTML = `<p class="card a-err" style="padding:24px">${esc(e.message)}</p>`;
    }
  }

  window.addEventListener("hashchange", render);
  render();
})();
