/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fileUrl } from "@/lib/storage";
import { reprocess, setOfferStatus } from "../../actions";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ stran?: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const [f] = await sql`select f.*, r.name as retailer from flyers f join retailers r on r.id = f.retailer_id where f.id = ${id}`;
  if (!f) notFound();
  const pages = await sql`select p.*, (select count(*)::int from offers o where o.page_id = p.id) as offers from flyer_pages p where flyer_id = ${id} order by page_no`;
  const sel = Number((await searchParams).stran ?? pages[0]?.page_no ?? 1);
  const page = pages.find((p) => p.page_no === sel);
  const offers = page ? await sql`select * from offers where page_id = ${page.id} order by confidence` : [];
  const approvable = offers.filter((o) => o.status === "pending_review" || o.status === "approved").map((o) => o.id);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap justify-between gap-3 items-end">
        <div>
          <div className="text-sm text-muted">{f.retailer} · {f.format} · status: {f.status}</div>
          <h1 className="text-2xl font-extrabold">{f.title ?? `Letak #${f.id}`}</h1>
          <div className="text-sm">Velja {f.valid_from?.toISOString().slice(0, 10) ?? "?"} – {f.valid_to?.toISOString().slice(0, 10) ?? "?"} · vir: <a className="underline" href={f.source_url}>{f.source_url}</a>{f.original_path && <> · <a className="underline" href={fileUrl(f.original_path)!}>original</a></>}</div>
          <div className="text-xs text-muted font-mono">SHA-256 {f.content_hash.slice(0, 16)}…</div>
          {f.error && <p className="text-red-700 text-sm">{f.error}</p>}
        </div>
        <form action={reprocess}><input type="hidden" name="flyer_id" value={f.id} /><button className="btn btn-ghost">Ponovno obdelaj celoten letak</button></form>
      </div>
      <div className="flex gap-1 flex-wrap">
        {pages.map((p) => (
          <Link key={p.id} href={`?stran=${p.page_no}`} className={`chip ${p.page_no === sel ? "on" : ""} ${p.status === "failed" ? "!border-red-600" : ""}`}>{p.page_no}<span className="opacity-70 text-xs">{p.offers}</span></Link>
        ))}
      </div>
      {page && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-2">{page.image_path ? <img src={fileUrl(page.image_path)!} alt={`Stran ${page.page_no}`} className="w-full h-auto" /> : <p className="text-muted text-sm p-4">Slika strani je bila po izteku letaka izbrisana.</p>}</div>
          <div className="flex flex-col gap-3">
            <div className="flex gap-2 flex-wrap items-center">
              <span className="text-sm">Status strani: <b>{page.status}</b></span>
              {page.error && <span className="text-sm text-red-700">{page.error}</span>}
              <form action={reprocess} className="ml-auto"><input type="hidden" name="flyer_id" value={f.id} /><input type="hidden" name="page_id" value={page.id} /><button className="btn btn-ghost text-sm">Ponovno obdelaj stran</button></form>
              {approvable.length > 0 && <form action={setOfferStatus}>{approvable.map((x) => <input key={x} type="hidden" name="id" value={x} />)}<input type="hidden" name="status" value="published" /><button className="btn btn-brand text-sm">Objavi vse na strani ({approvable.length})</button></form>}
            </div>
            <div className="card divide-y divide-line">
              {offers.map((o) => (
                <div key={o.id} className="p-3 flex gap-3 items-center text-sm">
                  {o.image_path && <img src={fileUrl(o.image_path)!} alt="" className="w-12 h-12 object-contain bg-mist rounded" />}
                  <div className="flex-1"><b>{o.brand} {o.name}</b> · {o.promo_price} € {o.regular_price && <s className="text-muted">{o.regular_price} €</s>}<div className="text-xs text-muted">zaupanje {Math.round(o.confidence * 100)} % · {o.status}</div></div>
                  <Link className="underline" href={`/admin/ponudbe/${o.id}?next=/admin/letaki/${f.id}?stran=${page.page_no}`}>Uredi</Link>
                </div>
              ))}
              {offers.length === 0 && <p className="p-3 text-sm text-muted">Na tej strani ni prepoznanih izdelkov.</p>}
            </div>
            <details className="card p-3"><summary className="font-semibold cursor-pointer">Rezultat OCR</summary><pre className="text-xs whitespace-pre-wrap mt-2 max-h-80 overflow-auto">{page.ocr_text ?? "—"}</pre></details>
            <details className="card p-3"><summary className="font-semibold cursor-pointer">Prebrane ponudbe (JSON)</summary><pre className="text-xs whitespace-pre-wrap mt-2 max-h-80 overflow-auto">{page.ai_raw ? JSON.stringify(page.ai_raw, null, 2) : "—"}</pre></details>
          </div>
        </div>
      )}
    </div>
  );
}
