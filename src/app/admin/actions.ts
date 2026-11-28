"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { audit, createSession, destroySession, login, requireAdmin } from "@/lib/auth";

const attempts = new Map<string, { n: number; until: number }>();

export async function loginAction(_: unknown, fd: FormData) {
  const email = String(fd.get("email") ?? "").trim();
  const a = attempts.get(email.toLowerCase());
  if (a && a.until > Date.now()) return { error: "Preveč neuspešnih poskusov. Poskusite čez 15 minut." };
  const s = await login(email, String(fd.get("password") ?? ""));
  if (!s) {
    const n = (a?.n ?? 0) + 1;
    attempts.set(email.toLowerCase(), { n, until: n >= 5 ? Date.now() + 15 * 60_000 : 0 });
    return { error: "Napačen e-naslov ali geslo." };
  }
  attempts.delete(email.toLowerCase());
  await createSession(s);
  redirect("/admin");
}

export async function logoutAction() { await destroySession(); redirect("/admin/prijava"); }

export async function triggerCrawl(fd: FormData) {
  const s = await requireAdmin();
  const retailer = String(fd.get("retailer") ?? "");
  const payload = retailer ? { retailer } : { retailer: "all" };
  const [job] = await sql`insert into jobs (kind, payload, created_by) values ('check_retailer', ${sql.json(payload)}, ${s.email}) returning id`;
  await audit(s.email, "job", job.id, "sproži zajem", null, payload);
  await dispatchWorkflow();
  revalidatePath("/admin");
}

export async function reprocess(fd: FormData) {
  const s = await requireAdmin();
  const flyerId = Number(fd.get("flyer_id"));
  const pageId = fd.get("page_id") ? Number(fd.get("page_id")) : null;
  const kind = pageId ? "reprocess_page" : "process_flyer";
  const payload = pageId ? { flyer_id: flyerId, page_id: pageId } : { flyer_id: flyerId };
  await sql`insert into jobs (kind, payload, created_by) values (${kind}, ${sql.json(payload)}, ${s.email})`;
  if (!pageId) await sql`update flyers set status = 'downloaded', error = null where id = ${flyerId}`;
  await audit(s.email, pageId ? "flyer_page" : "flyer", pageId ?? flyerId, "ponovna obdelava", null, payload);
  await dispatchWorkflow();
  revalidatePath(`/admin/letaki/${flyerId}`);
}

/** Če sta nastavljena GITHUB_TOKEN in GITHUB_REPO, takoj zažene delavca prek workflow_dispatch. Sicer ga pobere naslednji redni zagon. */
async function dispatchWorkflow() {
  const token = process.env.GITHUB_DISPATCH_TOKEN, repo = process.env.GITHUB_REPO;
  if (!token || !repo) return;
  await fetch(`https://api.github.com/repos/${repo}/actions/workflows/zajem.yml/dispatches`, {
    method: "POST", headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" }, body: JSON.stringify({ ref: "main", inputs: { naloga: "jobs" } }),
  }).catch(() => undefined);
}

export async function saveRetailer(fd: FormData) {
  const s = await requireAdmin("admin");
  const id = Number(fd.get("id"));
  const [before] = await sql`select * from retailers where id = ${id}`;
  let settings: Record<string, unknown>;
  try { settings = JSON.parse(String(fd.get("settings") || "{}")); } catch { throw new Error("Nastavitve niso veljaven JSON"); }
  const after = { source_url: String(fd.get("source_url")), enabled: fd.get("enabled") === "on", settings };
  await sql`update retailers set source_url = ${after.source_url}, enabled = ${after.enabled}, settings = ${sql.json(settings as never)} where id = ${id}`;
  await audit(s.email, "retailer", id, "uredi vir", before, after);
  revalidatePath("/admin/viri");
}

const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(String(v).replace(",", ".")));

export async function saveOffer(fd: FormData) {
  const s = await requireAdmin();
  const id = Number(fd.get("id"));
  const [before] = await sql`select * from offers where id = ${id}`;
  const status = String(fd.get("status") ?? before.status);
  const after = {
    name: String(fd.get("name")), brand: (fd.get("brand") as string) || null, category_id: num(fd.get("category_id")),
    quantity: num(fd.get("quantity")), unit: (fd.get("unit") as string) || null, pack_count: num(fd.get("pack_count")) ?? 1,
    promo_price: num(fd.get("promo_price")), regular_price: num(fd.get("regular_price")),
    regular_price_reliable: fd.get("regular_price_reliable") === "on", published_discount_pct: num(fd.get("published_discount_pct")),
    multi_buy_pay: num(fd.get("multi_buy_pay")), multi_buy_get: num(fd.get("multi_buy_get")),
    loyalty_card: fd.get("loyalty_card") === "on", weekend_only: fd.get("weekend_only") === "on", private_label: fd.get("private_label") === "on",
    limited_qty: (fd.get("limited_qty") as string) || null, conditions_text: (fd.get("conditions_text") as string) || null,
    valid_from: (fd.get("valid_from") as string) || null, valid_to: (fd.get("valid_to") as string) || null, status,
  };
  await sql`update offers set ${sql(after as never)}, updated_at = now() where id = ${id}`;
  await audit(s.email, "offer", id, status !== before.status ? `status: ${status}` : "popravek", before, after);
  revalidatePath("/admin/pregled");
  revalidatePath("/");
  const next = fd.get("next");
  if (next) redirect(String(next));
}

export async function setOfferStatus(fd: FormData) {
  const s = await requireAdmin();
  const ids = fd.getAll("id").map(Number);
  const status = String(fd.get("status"));
  if (!["published", "rejected", "pending_review"].includes(status)) throw new Error("Neveljaven status");
  for (const id of ids) {
    const [before] = await sql`update offers o set status = ${status}, updated_at = now() from (select id, status as old from offers where id = ${id}) b where o.id = b.id returning b.old`;
    await audit(s.email, "offer", id, `status: ${status}`, { status: before?.old }, { status });
  }
  revalidatePath("/admin/pregled");
  revalidatePath("/");
}

export async function saveCategory(fd: FormData) {
  const s = await requireAdmin("admin");
  const id = fd.get("id") ? Number(fd.get("id")) : null;
  const name = String(fd.get("name")).trim();
  const slug = String(fd.get("slug") || name).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const sort = Number(fd.get("sort") || 0);
  if (id) {
    const [before] = await sql`select * from categories where id = ${id}`;
    await sql`update categories set name = ${name}, slug = ${slug}, sort = ${sort} where id = ${id}`;
    await audit(s.email, "category", id, "uredi kategorijo", before, { name, slug, sort });
  } else {
    const [c] = await sql`insert into categories (name, slug, sort) values (${name}, ${slug}, ${sort}) returning id`;
    await audit(s.email, "category", c.id, "nova kategorija", null, { name, slug, sort });
  }
  revalidatePath("/admin/kategorije");
}
