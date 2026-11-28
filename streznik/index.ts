/**
 * Cloudflare Worker: javna stran je statična (mapa javno/, brez Workerja), ta koda teče samo za /api/*.
 * Administracija bere in piše v Postgres (Neon) prek Hyperdrive. Spremembe se na javni strani pokažejo po
 * naslednji objavi (GitHub Actions vsako uro preveri, ali je objava zahtevana).
 */
import postgres from "postgres";
import { cookie, hashPassword, readSession, signSession, verifyPassword, type Session } from "./auth.ts";
import { calc } from "./calc.ts";

export interface Env {
  ASSETS: Fetcher;
  HYPERDRIVE: Hyperdrive;
}

type Sql = postgres.Sql;
const COOKIE = "adn_admin";
const MAX_AGE = 60 * 60 * 12;
const OFFER_STATUS = ["published", "rejected", "pending_review", "approved"];

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const json = (data: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(data), { ...init, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...init.headers } });

let secretCache: string | null = null;
async function sessionSecret(sql: Sql) {
  if (secretCache) return secretCache;
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
  await sql`insert into app_settings (key, value) values ('session_secret', ${fresh}) on conflict (key) do nothing`;
  const [r] = await sql`select value from app_settings where key = 'session_secret'`;
  return (secretCache = r.value as string);
}

async function audit(sql: Sql, s: Session, entity: string, id: string | number, action: string, before: unknown, after: unknown) {
  await sql`insert into audit_log (actor, entity, entity_id, action, before, after)
    values (${s.email}, ${entity}, ${String(id)}, ${action}, ${before ? sql.json(before as never) : null}, ${after ? sql.json(after as never) : null})`;
}

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(String(v).replace(",", ".")));
const str = (v: unknown) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v).trim());

async function body(req: Request): Promise<Record<string, unknown>> {
  try { return (await req.json()) as Record<string, unknown>; } catch { throw new HttpError(400, "Neveljavna zahteva"); }
}

/** Opravilo za delavca: GitHub Actions vsako uro pogleda, ali čaka kakšno opravilo, in ga izvede. */
async function job(sql: Sql, s: Session, kind: string, payload: Record<string, unknown>) {
  const [j] = await sql`insert into jobs (kind, payload, created_by) values (${kind}, ${sql.json(payload as never)}, ${s.email}) returning id`;
  return j.id as number;
}

/** Javna stran se ob naslednjem urnem preverjanju na novo zgradi in objavi. */
async function requestPublish(sql: Sql) {
  await sql`insert into app_settings (key, value) values ('publish_requested', now()::text)
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
}

async function login(sql: Sql, req: Request) {
  const b = await body(req);
  const email = String(b.email ?? "").trim().toLowerCase(), pw = String(b.geslo ?? "");
  const [u] = await sql`select id, email, password_hash, role, failed_attempts, locked_until from admin_users where lower(email) = ${email}`;
  if (u?.locked_until && new Date(u.locked_until) > new Date()) throw new HttpError(429, "Preveč neuspešnih poskusov. Poskusite čez 15 minut.");
  const ok = u ? await verifyPassword(pw, u.password_hash) : (await hashPassword(pw), false);
  if (!ok) {
    if (u) await sql`update admin_users set failed_attempts = case when failed_attempts >= 4 then 0 else failed_attempts + 1 end,
      locked_until = case when failed_attempts >= 4 then now() + interval '15 minutes' else locked_until end where id = ${u.id}`;
    throw new HttpError(401, "Napačen e-naslov ali geslo.");
  }
  await sql`update admin_users set failed_attempts = 0, locked_until = null where id = ${u.id}`;
  const s: Session = { email: u.email, role: u.role, exp: Date.now() + MAX_AGE * 1000 };
  return json({ email: s.email, role: s.role }, {
    headers: { "set-cookie": `${COOKIE}=${await signSession(s, await sessionSecret(sql))}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE}` },
  });
}

const OFFER_FIELDS = ["name", "brand", "category_id", "quantity", "unit", "pack_count", "promo_price", "regular_price", "regular_price_reliable",
  "published_discount_pct", "multi_buy_pay", "multi_buy_get", "loyalty_card", "weekend_only", "private_label", "limited_qty", "conditions_text",
  "valid_from", "valid_to"] as const;
const NUMERIC = new Set(["category_id", "quantity", "pack_count", "promo_price", "regular_price", "published_discount_pct", "multi_buy_pay", "multi_buy_get"]);
const BOOL = new Set(["regular_price_reliable", "loyalty_card", "weekend_only", "private_label"]);

function offerPatch(b: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const k of OFFER_FIELDS) {
    if (!(k in b)) continue;
    out[k] = NUMERIC.has(k) ? num(b[k]) : BOOL.has(k) ? !!b[k] : str(b[k]);
  }
  if ("name" in out && !out.name) throw new HttpError(400, "Naziv je obvezen");
  if ("promo_price" in out && !(Number(out.promo_price) > 0)) throw new HttpError(400, "Akcijska cena mora biti večja od 0");
  if ("unit" in out && out.unit && !["g", "kg", "ml", "l", "kos"].includes(String(out.unit))) throw new HttpError(400, "Neveljavna enota");
  if ("pack_count" in out) out.pack_count = out.pack_count ?? 1;
  if (b.status !== undefined) {
    if (!OFFER_STATUS.includes(String(b.status))) throw new HttpError(400, "Neveljaven status");
    out.status = b.status;
  }
  return out;
}

const csvCell = (v: unknown) => {
  if (v === null || v === undefined) return "";
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "number" ? String(v).replace(".", ",") : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function exportCsv(sql: Sql) {
  const rows = await sql`select o.id, r.name as retailer, o.name, o.brand, o.private_label, c.name as category, o.quantity::float, o.unit, o.pack_count,
      o.promo_price::float, o.regular_price::float, o.regular_price_reliable, o.published_discount_pct::float, o.multi_buy_pay, o.multi_buy_get,
      o.loyalty_card, o.weekend_only, o.limited_qty, o.conditions_text, o.valid_from, o.valid_to, f.title as flyer, p.page_no, f.source_url,
      o.confidence::float, o.status
    from offers o join retailers r on r.id = o.retailer_id join flyers f on f.id = o.flyer_id join flyer_pages p on p.id = o.page_id
    left join categories c on c.id = o.category_id order by r.name, o.valid_from desc nulls last, o.name limit 50000`;
  const head = ["ID", "Trgovec", "Naziv", "Znamka", "Lastna znamka", "Kategorija", "Količina", "Enota", "Kosov", "Akcijska cena", "Redna cena",
    "Redna cena v letaku", "Popust %", "Prihranek €", "Cena na enoto", "Enota cene", "Pogoji", "Velja od", "Velja do", "Letak", "Stran", "Vir", "Zaupanje", "Status"];
  const lines = [head.join(";")];
  for (const r of rows) {
    const c = calc(r as never);
    const cond = [r.multi_buy_pay && r.multi_buy_get ? `${r.multi_buy_pay}+${r.multi_buy_get - r.multi_buy_pay}` : "", r.loyalty_card ? "kartica" : "",
      r.weekend_only ? "vikend" : "", r.limited_qty ?? "", r.conditions_text ?? ""].filter(Boolean).join("; ");
    lines.push([r.id, r.retailer, r.name, r.brand, r.private_label ? "da" : "ne", r.category, r.quantity, r.unit, r.pack_count, r.promo_price,
      r.regular_price, r.regular_price_reliable ? "da" : "ne", c.discountPct, c.savings, c.unitPrice, c.unitLabel, cond, r.valid_from, r.valid_to,
      r.flyer, r.page_no, r.source_url, r.confidence, r.status].map(csvCell).join(";"));
  }
  return new Response("﻿" + lines.join("\r\n"), { headers: {
    "content-type": "text/csv; charset=utf-8", "cache-control": "no-store",
    "content-disposition": `attachment; filename="akcije-${new Date().toISOString().slice(0, 10)}.csv"`,
  } });
}

async function admin(sql: Sql, req: Request, path: string[]): Promise<Response> {
  const [route, id] = path;
  const m = req.method;
  if (route === "prijava" && m === "POST") return login(sql, req);
  if (route === "odjava" && m === "POST") return json({ ok: true }, { headers: { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` } });

  const s = await readSession(cookie(req.headers.get("cookie"), COOKIE), await sessionSecret(sql));
  if (!s) throw new HttpError(401, "Prijava je obvezna");
  const need = (role: "admin") => { if (s.role !== role) throw new HttpError(403, "Za to potrebujete pravice administratorja"); };
  const get = m === "GET", post = m === "POST";

  if (route === "seja" && get) return json({ email: s.email, role: s.role });

  if (route === "povzetek" && get) {
    const retailers = await sql`select r.id, r.slug, r.name, r.enabled,
        (select row_to_json(c) from (select started_at, status, flyers_new, message from crawl_runs where retailer_id = r.id order by started_at desc limit 1) c) as last_run,
        (select row_to_json(f) from (select id, title, status, valid_from, valid_to, error from flyers where retailer_id = r.id order by detected_at desc limit 1) f) as last_flyer
      from retailers r order by r.name`;
    const [counts] = await sql`select
        (select count(*)::int from offers where status = 'pending_review') as review,
        (select count(*)::int from offers where status = 'published' and coalesce(valid_to, current_date) >= current_date) as live,
        (select count(*)::int from jobs where status in ('pending', 'running')) as jobs,
        (select count(*)::int from error_log where at > now() - interval '7 days') as errors,
        (select value from app_settings where key = 'publish_requested') as publish_requested,
        (select value from app_settings where key = 'published_at') as published_at`;
    return json({ retailers, counts });
  }

  if (route === "kategorije" && get) return json(await sql`select id, name, slug, sort from categories order by sort, name`);
  if (route === "kategorija" && post) {
    need("admin");
    const b = await body(req);
    const name = str(b.name);
    if (!name) throw new HttpError(400, "Ime je obvezno");
    const slug = String(b.slug || name).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const sort = Number(b.sort || 0);
    if (b.id) {
      const [before] = await sql`select * from categories where id = ${Number(b.id)}`;
      await sql`update categories set name = ${name}, slug = ${slug}, sort = ${sort} where id = ${Number(b.id)}`;
      await audit(sql, s, "category", Number(b.id), "uredi kategorijo", before, { name, slug, sort });
    } else {
      const [c] = await sql`insert into categories (name, slug, sort) values (${name}, ${slug}, ${sort}) returning id`;
      await audit(sql, s, "category", c.id, "nova kategorija", null, { name, slug, sort });
    }
    return json({ ok: true });
  }

  if (route === "pregled" && get) {
    return json(await sql`select o.*, r.name as retailer, p.page_no, p.image_path as page_image, f.title as flyer_title
      from offers o join retailers r on r.id = o.retailer_id join flyer_pages p on p.id = o.page_id join flyers f on f.id = o.flyer_id
      where o.status = 'pending_review' order by o.confidence asc, o.id limit 30`);
  }

  if (route === "ponudba" && id) {
    const oid = Number(id);
    if (get) {
      const [o] = await sql`select o.*, r.name as retailer, p.page_no, p.image_path as page_image, f.title as flyer_title
        from offers o join retailers r on r.id = o.retailer_id join flyer_pages p on p.id = o.page_id join flyers f on f.id = o.flyer_id where o.id = ${oid}`;
      if (!o) throw new HttpError(404, "Ponudba ne obstaja");
      return json(o);
    }
    if (post) {
      const patch = offerPatch(await body(req));
      const [before] = await sql`select * from offers where id = ${oid}`;
      if (!before) throw new HttpError(404, "Ponudba ne obstaja");
      if (Object.keys(patch).length) await sql`update offers set ${sql(patch as never)}, updated_at = now() where id = ${oid}`;
      await requestPublish(sql);
      await audit(sql, s, "offer", oid, patch.status && patch.status !== before.status ? `status: ${patch.status}` : "popravek", before, patch);
      return json({ ok: true });
    }
  }

  if (route === "status" && post) {
    const b = await body(req);
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter((x) => x > 0);
    const status = String(b.status);
    if (!OFFER_STATUS.includes(status) || !ids.length) throw new HttpError(400, "Neveljaven status");
    const rows = await sql`update offers o set status = ${status}, updated_at = now() from (select id, status as old from offers where id = any(${ids})) b
      where o.id = b.id returning o.id, b.old`;
    await requestPublish(sql);
    for (const r of rows) await audit(sql, s, "offer", r.id, `status: ${status}`, { status: r.old }, { status });
    return json({ ok: true, n: rows.length });
  }

  if (route === "letaki" && get) {
    return json(await sql`select f.id, r.name as retailer, f.title, f.format, f.status, f.valid_from, f.valid_to, f.page_count, f.error, f.detected_at,
        (select count(*)::int from offers o where o.flyer_id = f.id) as offers,
        (select count(*)::int from offers o where o.flyer_id = f.id and o.status = 'pending_review') as review
      from flyers f join retailers r on r.id = f.retailer_id order by f.detected_at desc limit 200`);
  }

  if (route === "letak" && id && get) {
    const [f] = await sql`select f.id, f.title, f.format, f.status, f.valid_from, f.valid_to, f.source_url, f.content_hash, f.error, r.name as retailer
      from flyers f join retailers r on r.id = f.retailer_id where f.id = ${Number(id)}`;
    if (!f) throw new HttpError(404, "Letak ne obstaja");
    const pages = await sql`select p.id, p.page_no, p.image_path, p.status, p.error, p.ocr_text, p.ai_raw,
        (select count(*)::int from offers o where o.page_id = p.id) as offers
      from flyer_pages p where p.flyer_id = ${f.id} order by p.page_no`;
    const offers = await sql`select id, page_id, name, brand, promo_price, regular_price, confidence, status, image_path from offers
      where flyer_id = ${f.id} order by page_id, confidence`;
    return json({ flyer: f, pages, offers });
  }

  if (route === "obdelaj" && post) {
    const b = await body(req);
    const flyerId = Number(b.flyer_id), pageId = b.page_id ? Number(b.page_id) : null;
    if (!(flyerId > 0)) throw new HttpError(400, "Manjka letak");
    const payload = pageId ? { flyer_id: flyerId, page_id: pageId } : { flyer_id: flyerId };
    await job(sql, s, pageId ? "reprocess_page" : "process_flyer", payload);
    if (!pageId) await sql`update flyers set status = 'downloaded', error = null where id = ${flyerId}`;
    await audit(sql, s, pageId ? "flyer_page" : "flyer", pageId ?? flyerId, "ponovna obdelava", null, payload);
    return json({ ok: true });
  }

  if (route === "zajem" && post) {
    const b = await body(req);
    const payload = { retailer: str(b.retailer) ?? "all" };
    const jid = await job(sql, s, "check_retailer", payload);
    await audit(sql, s, "job", jid, "sproži zajem", null, payload);
    return json({ ok: true });
  }

  if (route === "objavi" && post) {
    await requestPublish(sql);
    await audit(sql, s, "site", "javno", "zahteva objavo", null, null);
    return json({ ok: true });
  }

  if (route === "viri") {
    if (get) return json(await sql`select id, slug, name, source_url, enabled, settings from retailers order by name`);
    if (post && id) {
      need("admin");
      const b = await body(req);
      let settings = b.settings;
      if (typeof settings === "string") { try { settings = JSON.parse(settings || "{}"); } catch { throw new HttpError(400, "Nastavitve niso veljaven JSON"); } }
      const after = { source_url: String(b.source_url ?? ""), enabled: !!b.enabled, settings: settings ?? {} };
      const [before] = await sql`select source_url, enabled, settings from retailers where id = ${Number(id)}`;
      await sql`update retailers set source_url = ${after.source_url}, enabled = ${after.enabled}, settings = ${sql.json(after.settings as never)} where id = ${Number(id)}`;
      await audit(sql, s, "retailer", Number(id), "uredi vir", before, after);
      return json({ ok: true });
    }
  }

  if (route === "zgodovina" && get) return json(await sql`select id, at, actor, entity, entity_id, action, before, after from audit_log order by at desc limit 200`);
  if (route === "napake" && get) return json(await sql`select id, at, scope, ref, message, details from error_log order by at desc limit 200`);
  if (route === "izvoz" && get) return exportCsv(sql);

  if (route === "slika" && get) {
    const p = new URL(req.url).searchParams.get("p") ?? "";
    const [f] = await sql`select data, content_type from files where path = ${p}`;
    if (!f) throw new HttpError(404, "Slike ni");
    return new Response(new Uint8Array(f.data), { headers: { "content-type": f.content_type ?? "image/jpeg", "cache-control": "private, max-age=3600" } });
  }

  throw new HttpError(404, "Ni najdeno");
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (req.method !== "GET") {
      // zaščita pred CSRF: piškotek je SameSite=Strict, poleg tega mora zahteva priti z iste strani in nositi glavo, ki je obrazec ne more poslati
      const origin = req.headers.get("origin");
      if ((origin && origin !== url.origin) || req.headers.get("x-adn") !== "1") return json({ error: "Zavrnjeno" }, { status: 403 });
    }
    const parts = url.pathname.split("/").filter(Boolean); // api, admin, route, id
    if (parts[1] !== "admin") return json({ error: "Ni najdeno" }, { status: 404 });
    const sql = postgres(env.HYPERDRIVE.connectionString, { max: 5, fetch_types: false, prepare: true });
    try {
      return await admin(sql, req, parts.slice(2));
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, { status: e.status });
      console.error(e);
      return json({ error: "Napaka na strežniku" }, { status: 500 });
    } finally {
      ctx.waitUntil(sql.end());
    }
  },
} satisfies ExportedHandler<Env>;
