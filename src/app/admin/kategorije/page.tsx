import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { saveCategory } from "../actions";

export default async function Page() {
  await requireAdmin("admin");
  const cats = await sql`select c.*, (select count(*)::int from offers o where o.category_id = c.id) as n from categories c order by sort`;
  return (
    <div className="flex flex-col gap-3 max-w-3xl">
      <h1 className="text-3xl font-extrabold">Kategorije</h1>
      <p className="text-sm text-muted">Napačno razvrščen izdelek popravite v urejanju ponudbe.</p>
      {[...cats, { id: "", name: "", slug: "", sort: cats.length + 1, n: 0 }].map((c) => (
        <form key={c.id || "nova"} action={saveCategory} className="card p-3 grid gap-2 grid-cols-[1fr_1fr_80px_auto] items-end">
          <input type="hidden" name="id" value={c.id} />
          <label className="text-xs font-semibold">Ime<input name="name" defaultValue={c.name} required className="field mt-0.5" placeholder="Nova kategorija" /></label>
          <label className="text-xs font-semibold">Oznaka v URL<input name="slug" defaultValue={c.slug} className="field mt-0.5" /></label>
          <label className="text-xs font-semibold">Vrstni red<input name="sort" type="number" defaultValue={c.sort} className="field mt-0.5" /></label>
          <button className="btn btn-brand">{c.id ? "Shrani" : "Dodaj"}</button>
        </form>
      ))}
    </div>
  );
}
