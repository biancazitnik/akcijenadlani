import Link from "next/link";
import { sql } from "@/lib/db";
import { formatDate, plural } from "@/lib/calc";
export const dynamic = "force-dynamic";
export const metadata = { title: "Trgovine" };
export default async function Page() {
  const rows = await sql`
    select r.slug, r.name, r.brand_color,
      (select count(*)::int from offers o where o.retailer_id = r.id and o.status = 'published' and coalesce(o.valid_to, current_date) >= current_date) as offers,
      (select json_build_object('id', f.id, 'title', f.title, 'from', f.valid_from, 'to', f.valid_to) from flyers f
        where f.retailer_id = r.id and f.status = 'published' order by f.valid_from desc nulls last limit 1) as flyer
    from retailers r where r.enabled order by r.name`;
  return (
    <div className="wrap py-6">
      <h1 className="text-3xl font-extrabold mb-4">Trgovine</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <Link key={r.slug} href={`/trgovine/${r.slug}`} className="card p-4 hover:border-brand flex flex-col gap-1" style={{ borderTop: `4px solid ${r.brand_color}` }}>
            <div className="text-xl font-extrabold">{r.name}</div>
            <div className="text-sm">{plural(r.offers, ["aktualna ponudba", "aktualni ponudbi", "aktualne ponudbe", "aktualnih ponudb"])}</div>
            <div className="text-sm text-muted">{r.flyer ? `${r.flyer.title ?? "Letak"}, ${formatDate(r.flyer.from)}–${formatDate(r.flyer.to)}` : "Letak še ni objavljen"}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
