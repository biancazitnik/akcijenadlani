/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fileUrl } from "@/lib/storage";
import { OfferForm } from "../../OfferForm";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ next?: string }> }) {
  await requireAdmin();
  const [o] = await sql`select o.*, p.image_path as page_image from offers o join flyer_pages p on p.id = o.page_id where o.id = ${Number((await params).id)}`;
  if (!o) notFound();
  const cats = await sql<{ id: number; name: string }[]>`select id, name from categories order by sort`;
  const history = await sql`select at, actor, action, before, after from audit_log where entity = 'offer' and entity_id = ${String(o.id)} order by at desc`;
  const next = (await searchParams).next;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
      <div className="relative card overflow-hidden self-start">
        {o.page_image ? <img src={fileUrl(o.page_image)!} alt="" className="w-full h-auto" /> : <p className="text-muted text-sm p-4">Slika strani ni več shranjena.</p>}
        {o.bbox && <div className="absolute border-2 border-accent" style={{ left: `${o.bbox.x * 100}%`, top: `${o.bbox.y * 100}%`, width: `${o.bbox.w * 100}%`, height: `${o.bbox.h * 100}%` }} />}
      </div>
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-extrabold">Ponudba #{o.id}</h1>
        <div className="card p-4"><OfferForm o={o} cats={cats} next={next && next.startsWith("/admin") ? next : undefined} /></div>
        <div className="card p-4"><h2 className="font-extrabold mb-2">Zgodovina sprememb</h2>
          {history.length === 0 ? <p className="text-sm text-muted">Brez sprememb.</p> : history.map((h, i) => (
            <div key={i} className="text-sm border-t border-line py-1"><b>{new Date(h.at).toLocaleString("sl-SI")}</b> · {h.actor} · {h.action}</div>))}
        </div>
      </div>
    </div>
  );
}
