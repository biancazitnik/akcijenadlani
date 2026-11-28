/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fileUrl } from "@/lib/storage";
import { OfferForm } from "../OfferForm";

export default async function Page() {
  await requireAdmin();
  const cats = await sql<{ id: number; name: string }[]>`select id, name from categories order by sort`;
  const rows = await sql`
    select o.*, r.name as retailer, p.page_no, p.image_path as page_image, f.title as flyer_title
    from offers o join retailers r on r.id = o.retailer_id join flyer_pages p on p.id = o.page_id join flyers f on f.id = o.flyer_id
    where o.status = 'pending_review' order by o.confidence asc, o.id limit 30`;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold">Ponudbe v pregledu</h1>
      <p className="text-sm text-muted">Ponudbe z nizko oceno zaupanja (najprej najmanj zanesljive). Primerjajte z izsekom letaka, popravite in potrdite.</p>
      {rows.length === 0 && <p className="card p-6 text-muted">Ni ponudb za pregled.</p>}
      {rows.map((o) => (
        <div key={o.id} className="card p-4 grid gap-4 md:grid-cols-[220px_1fr]">
          <div className="flex flex-col gap-2">
            <div className="relative bg-mist rounded overflow-hidden">
              {o.page_image ? <img src={fileUrl(o.page_image)!} alt="" className="w-full h-auto" /> : <p className="text-muted text-sm p-4">Slika strani ni več shranjena.</p>}
              {o.bbox && <div className="absolute border-2 border-accent" style={{ left: `${o.bbox.x * 100}%`, top: `${o.bbox.y * 100}%`, width: `${o.bbox.w * 100}%`, height: `${o.bbox.h * 100}%` }} />}
            </div>
            {o.image_path && <img src={fileUrl(o.image_path)!} alt="Izrez izdelka" className="w-24 h-24 object-contain bg-mist rounded" />}
            <div className="text-xs">{o.retailer}, {o.flyer_title}, <Link className="underline" href={`/admin/letaki/${o.flyer_id}?stran=${o.page_no}`}>str. {o.page_no}</Link></div>
            <div className={`text-xs font-bold ${o.confidence < 0.5 ? "text-red-700" : "text-accent"}`}>Zaupanje {Math.round(o.confidence * 100)} %</div>
            {o.raw?.notes && <div className="text-xs text-muted">{o.raw.notes}</div>}
          </div>
          <OfferForm o={o} cats={cats} next="/admin/pregled" />
        </div>
      ))}
    </div>
  );
}
