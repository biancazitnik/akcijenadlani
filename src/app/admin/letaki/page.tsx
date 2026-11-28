import Link from "next/link";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  const flyers = await sql`
    select f.*, r.name as retailer,
      (select count(*)::int from flyer_pages p where p.flyer_id = f.id and p.status = 'failed') as failed_pages,
      (select count(*)::int from offers o where o.flyer_id = f.id) as offers,
      (select count(*)::int from offers o where o.flyer_id = f.id and o.status = 'pending_review') as review
    from flyers f join retailers r on r.id = f.retailer_id order by f.detected_at desc limit 200`;
  const jobs = await sql`select * from jobs order by created_at desc limit 15`;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-extrabold">Letaki</h1>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Trgovec</th><th>Letak</th><th>Format</th><th>Veljavnost</th><th>Strani</th><th>Ponudbe</th><th>Status</th></tr></thead>
          <tbody>{flyers.map((f) => (
            <tr key={f.id}>
              <td>{f.retailer}</td>
              <td><Link className="underline font-semibold" href={`/admin/letaki/${f.id}`}>{f.title ?? `#${f.id}`}</Link></td>
              <td>{f.format}</td>
              <td className="num">{f.valid_from?.toISOString?.().slice(0, 10) ?? "?"} – {f.valid_to?.toISOString?.().slice(0, 10) ?? "?"}</td>
              <td>{f.page_count ?? "—"}{f.failed_pages > 0 && <span className="text-red-700"> ({f.failed_pages} napak)</span>}</td>
              <td>{f.offers}{f.review > 0 && <span className="text-accent"> ({f.review} v pregledu)</span>}</td>
              <td className={f.status === "failed" ? "text-red-700 font-semibold" : ""}>{f.status}{f.error && <div className="text-xs">{f.error}</div>}</td>
            </tr>))}
            {flyers.length === 0 && <tr><td colSpan={7} className="text-muted">Še ni zajetih letakov. Sprožite zajem na strani Pregled.</td></tr>}
          </tbody>
        </table>
      </div>
      <div>
        <h2 className="text-xl font-extrabold mb-2">Zadnja opravila</h2>
        <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>#</th><th>Vrsta</th><th>Podatki</th><th>Status</th><th>Ustvaril</th><th>Napaka</th></tr></thead>
          <tbody>{jobs.map((j) => <tr key={j.id}><td>{j.id}</td><td>{j.kind}</td><td className="font-mono text-xs">{JSON.stringify(j.payload)}</td><td>{j.status}</td><td>{j.created_by ?? "cron"}</td><td className="text-xs text-red-700">{j.error}</td></tr>)}</tbody></table></div>
      </div>
    </div>
  );
}
