import { notFound } from "next/navigation";
import Link from "next/link";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/calc";
import { OfferBrowser, type SP } from "@/components/OfferBrowser";
export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const { slug } = await params;
  const [r] = await sql`select * from retailers where slug = ${slug}`;
  if (!r) notFound();
  const flyers = await sql`select id, title, valid_from, valid_to, page_count, source_url from flyers where retailer_id = ${r.id} and status in ('published','archived') order by valid_from desc nulls last limit 12`;
  return (
    <div className="wrap py-6">
      <h1 className="text-3xl font-extrabold mb-1">{r.name}</h1>
      <p className="text-sm text-muted mb-4">Vir: <a className="underline" href={r.source_url} rel="noopener">{r.source_url}</a></p>
      {flyers.length > 0 && (
        <div className="flex gap-2 overflow-x-auto mb-5">
          {flyers.map((f) => (
            <Link key={f.id} href={`/letak/${f.id}/1`} className="card px-3 py-2 min-w-[170px] text-sm">
              <div className="font-semibold">{f.title ?? "Letak"}</div>
              <div className="text-muted">{formatDate(f.valid_from)}–{formatDate(f.valid_to)} · {f.page_count ?? "?"} strani</div>
            </Link>
          ))}
        </div>
      )}
      <OfferBrowser base={`/trgovine/${slug}`} sp={await searchParams} filter={{ retailer: slug }} showRetailerFilter={false} />
    </div>
  );
}
