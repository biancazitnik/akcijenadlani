import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { saveRetailer, triggerCrawl } from "../actions";

export default async function Page() {
  await requireAdmin("admin");
  const rows = await sql`select * from retailers order by name`;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold">Viri letakov</h1>
      <p className="text-sm text-muted">Pri Eurospinu v nastavitvah izberete prodajno mesto, npr. {`{"store_id": "000002"}`}. Seznam načinov dostopa za vsakega trgovca je v docs/viri.md.</p>
      {rows.map((r) => (
        <form key={r.id} action={saveRetailer} className="card p-4 grid gap-3 md:grid-cols-[140px_1fr_1fr_auto] items-start">
          <input type="hidden" name="id" value={r.id} />
          <div><div className="font-extrabold">{r.name}</div><div className="text-xs text-muted">modul: {r.module}</div>
            <label className="flex items-center gap-2 text-sm mt-2"><input type="checkbox" name="enabled" defaultChecked={r.enabled} />vklopljen</label></div>
          <label className="text-sm font-semibold">URL vira<input name="source_url" defaultValue={r.source_url} className="field mt-1" /></label>
          <label className="text-sm font-semibold">Nastavitve (JSON)<textarea name="settings" defaultValue={JSON.stringify(r.settings)} rows={2} className="field mt-1 font-mono text-sm" /></label>
          <div className="flex flex-col gap-2"><button className="btn btn-brand">Shrani</button>
            <button formAction={triggerCrawl} name="retailer" value={r.slug} className="btn btn-ghost text-sm">Sproži zajem</button></div>
        </form>
      ))}
    </div>
  );
}
