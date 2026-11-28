import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  const rows = await sql`select * from error_log order by at desc limit 200`;
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-extrabold">Dnevnik napak</h1>
      <div className="card overflow-x-auto"><table className="tbl">
        <thead><tr><th>Čas</th><th>Področje</th><th>Sklic</th><th>Napaka</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td className="num text-sm">{new Date(r.at).toLocaleString("sl-SI")}</td><td className="text-sm">{r.scope}</td><td className="text-sm">{r.ref}</td>
          <td className="text-sm">{r.message}{r.details && <details><summary className="text-xs cursor-pointer">podrobnosti</summary><pre className="text-xs whitespace-pre-wrap">{JSON.stringify(r.details, null, 2)}</pre></details>}</td></tr>)}
          {rows.length === 0 && <tr><td colSpan={4} className="text-muted">Ni napak.</td></tr>}</tbody></table></div>
    </div>
  );
}
