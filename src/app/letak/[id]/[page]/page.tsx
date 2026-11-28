/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";
import Link from "next/link";
import { sql } from "@/lib/db";
import { fileUrl } from "@/lib/storage";
import { eur, formatDate, displayName } from "@/lib/calc";
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string; page: string }>; searchParams: Promise<{ ponudba?: string }> }) {
  const { id, page } = await params;
  const { ponudba } = await searchParams;
  const [f] = await sql`select f.*, r.name as retailer_name, r.slug as retailer_slug from flyers f join retailers r on r.id = f.retailer_id where f.id = ${Number(id)}`;
  if (!f) notFound();
  const [p] = await sql`select * from flyer_pages where flyer_id = ${f.id} and page_no = ${Number(page)}`;
  if (!p) notFound();
  const offers = await sql`select id, name, brand, promo_price, bbox, status from offers where page_id = ${p.id} and status = 'published' order by id`;
  const hl = Number(ponudba);
  return (
    <div className="wrap py-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div>
        {!p.image_path ? (
          <div className="card p-6 text-muted">Ta letak je potekel, zato njegove strani ne hranimo več. Ponudbe in povezava na izvirni letak trgovca ostanejo.</div>
        ) : <div className="relative card overflow-hidden">
          <img src={fileUrl(p.image_path)!} alt={`${f.retailer_name}, ${f.title ?? "letak"}, stran ${p.page_no}`} className="w-full h-auto block" />
          {offers.filter((o) => o.bbox).map((o) => (
            <a key={o.id} href={`#o${o.id}`} title={o.name} className={`absolute border-2 rounded ${o.id === hl ? "border-accent bg-accent/10" : "border-transparent hover:border-brand"}`}
              style={{ left: `${o.bbox.x * 100}%`, top: `${o.bbox.y * 100}%`, width: `${o.bbox.w * 100}%`, height: `${o.bbox.h * 100}%` }} />
          ))}
        </div>}
        <div className="flex justify-between mt-3">
          {p.page_no > 1 ? <Link className="btn btn-ghost" href={`/letak/${f.id}/${p.page_no - 1}`}>← Stran {p.page_no - 1}</Link> : <span />}
          {p.page_no < (f.page_count ?? 0) && <Link className="btn btn-ghost" href={`/letak/${f.id}/${p.page_no + 1}`}>Stran {p.page_no + 1} →</Link>}
        </div>
      </div>
      <aside className="flex flex-col gap-4">
        <div>
          <div className="text-xs font-bold uppercase">{f.retailer_name}</div>
          <h1 className="text-2xl font-extrabold">{f.title ?? "Letak"}, stran {p.page_no}</h1>
          <p className="text-sm text-muted">Velja {formatDate(f.valid_from)}–{formatDate(f.valid_to)}{f.store_scope ? ` · ${f.store_scope}` : ""}</p>
          <p className="text-sm mt-2">Izvirni letak: <a href={f.source_url} className="underline text-brand" rel="noopener">{new URL(f.source_url).host}</a></p>
        </div>
        <div className="card divide-y divide-line">
          {offers.length === 0 && <p className="p-3 text-sm text-muted">Na tej strani ni objavljenih ponudb.</p>}
          {offers.map((o) => (
            <div key={o.id} id={`o${o.id}`} className={`p-3 flex justify-between gap-3 ${o.id === hl ? "bg-accent-soft" : ""}`}>
              <span>{displayName(o.brand, o.name)}</span><span className="font-bold num">{eur(o.promo_price)}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
