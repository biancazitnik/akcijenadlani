import Link from "next/link";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  const rows = await sql`select * from audit_log order by at desc limit 300`;
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-extrabold">Zgodovina sprememb</h1>
      <div className="card overflow-x-auto"><table className="tbl">
        <thead><tr><th>Čas</th><th>Kdo</th><th>Kaj</th><th>Dejanje</th><th>Spremembe</th></tr></thead>
        <tbody>{rows.map((r) => {
          const changed = r.before && r.after ? Object.keys(r.after).filter((k) => JSON.stringify(r.before[k]) !== JSON.stringify(r.after[k])) : [];
          return (
            <tr key={r.id}>
              <td className="num text-sm">{new Date(r.at).toLocaleString("sl-SI")}</td><td className="text-sm">{r.actor}</td>
              <td className="text-sm">{r.entity === "offer" ? <Link className="underline" href={`/admin/ponudbe/${r.entity_id}`}>ponudba #{r.entity_id}</Link> : `${r.entity} #${r.entity_id}`}</td>
              <td className="text-sm">{r.action}</td>
              <td className="text-xs">{changed.map((k) => <div key={k}><b>{k}</b>: {JSON.stringify(r.before[k])} → {JSON.stringify(r.after[k])}</div>)}</td>
            </tr>);
        })}</tbody></table></div>
    </div>
  );
}
