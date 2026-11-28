import Link from "next/link";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { triggerCrawl } from "./actions";

const STATUS: Record<string, string> = { detected: "zaznan", downloaded: "prenesen", split: "razdeljen", processing: "v obdelavi", review: "v pregledu", published: "objavljen", failed: "napaka", archived: "arhiviran" };

export default async function Page() {
  await requireAdmin();
  const retailers = await sql`
    select r.id, r.slug, r.name, r.enabled,
      (select row_to_json(c) from (select started_at, finished_at, status, flyers_found, flyers_new, message from crawl_runs where retailer_id = r.id order by started_at desc limit 1) c) as last_run,
      (select row_to_json(f) from (select id, title, status, valid_from, valid_to, error from flyers where retailer_id = r.id order by detected_at desc limit 1) f) as last_flyer
    from retailers r order by r.name`;
  const [counts] = await sql`select
    (select count(*)::int from offers where status = 'pending_review') as review,
    (select count(*)::int from offers where status = 'published' and coalesce(valid_to, current_date) >= current_date) as live,
    (select count(*)::int from jobs where status in ('pending','running')) as jobs,
    (select count(*)::int from error_log where at > now() - interval '7 days') as errors`;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Administracija</h1>
        <form action={triggerCrawl}><button className="btn btn-brand">Preveri vse vire zdaj</button></form>
      </div>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {[["Ponudbe v pregledu", counts.review, "/admin/pregled"], ["Objavljene ponudbe", counts.live, "/akcije"], ["Opravila v vrsti", counts.jobs, "/admin/letaki"], ["Napake (7 dni)", counts.errors, "/admin/napake"]].map(([l, v, h]) => (
          <Link key={l as string} href={h as string} className="card p-4"><div className="text-sm text-muted">{l}</div><div className="text-3xl font-extrabold num">{v as number}</div></Link>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Trgovec</th><th>Zadnje preverjanje</th><th>Zadnji letak</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {retailers.map((r) => (
              <tr key={r.id}>
                <td className="font-semibold">{r.name}{!r.enabled && <span className="text-xs text-muted"> (izklopljen)</span>}</td>
                <td className="text-sm">{r.last_run ? <>{new Date(r.last_run.started_at).toLocaleString("sl-SI")}<br /><span className="text-muted">{r.last_run.status}, novih {r.last_run.flyers_new ?? 0}{r.last_run.message ? `, ${r.last_run.message}` : ""}</span></> : <span className="text-muted">še ni bilo</span>}</td>
                <td className="text-sm">{r.last_flyer ? <Link className="underline" href={`/admin/letaki/${r.last_flyer.id}`}>{r.last_flyer.title ?? "Letak"} ({r.last_flyer.valid_from ?? "?"} – {r.last_flyer.valid_to ?? "?"})</Link> : "—"}</td>
                <td className="text-sm">{r.last_flyer ? <span className={r.last_flyer.status === "failed" ? "text-red-700 font-semibold" : ""}>{STATUS[r.last_flyer.status]}</span> : "—"}{r.last_flyer?.error && <div className="text-xs text-red-700">{r.last_flyer.error}</div>}</td>
                <td><form action={triggerCrawl}><input type="hidden" name="retailer" value={r.slug} /><button className="btn btn-ghost text-sm">Sproži zajem</button></form></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
