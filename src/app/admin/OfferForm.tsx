import { saveOffer } from "./actions";

type Row = Record<string, unknown>;
const d = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : (v as string) ?? "");
const s = (v: unknown) => (v == null ? "" : String(v));

export function OfferForm({ o, cats, next }: { o: Row; cats: { id: number; name: string }[]; next?: string }) {
  const F = ({ n, l, type = "text", w = "" }: { n: string; l: string; type?: string; w?: string }) => (
    <label className={`text-xs font-semibold ${w}`}>{l}<input name={n} id={`${n}-${o.id}`} type={type} step={type === "number" ? "any" : undefined} defaultValue={type === "date" ? d(o[n]) : s(o[n])} className="field mt-0.5 text-sm" /></label>
  );
  const C = ({ n, l }: { n: string; l: string }) => <label className="text-sm flex gap-2 items-center"><input type="checkbox" name={n} defaultChecked={!!o[n]} />{l}</label>;
  return (
    <form action={saveOffer} className="grid gap-2 grid-cols-2 sm:grid-cols-4">
      <input type="hidden" name="id" value={s(o.id)} />
      {next && <input type="hidden" name="next" value={next} />}
      <F n="name" l="Naziv" w="col-span-2" /><F n="brand" l="Znamka" />
      <label className="text-xs font-semibold">Kategorija<select name="category_id" defaultValue={s(o.category_id)} className="field mt-0.5 text-sm"><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <F n="promo_price" l="Akcijska cena €" type="number" /><F n="regular_price" l="Redna/prejšnja cena €" type="number" />
      <F n="published_discount_pct" l="Objavljen popust %" type="number" /><F n="quantity" l="Količina" type="number" />
      <label className="text-xs font-semibold">Enota<select name="unit" defaultValue={s(o.unit)} className="field mt-0.5 text-sm">{["", "g", "kg", "ml", "l", "kos"].map((u) => <option key={u} value={u}>{u || "—"}</option>)}</select></label>
      <F n="pack_count" l="Kosov v pakiranju" type="number" /><F n="multi_buy_pay" l="Akcija: plačaš" type="number" /><F n="multi_buy_get" l="Akcija: dobiš" type="number" />
      <F n="valid_from" l="Velja od" type="date" /><F n="valid_to" l="Velja do" type="date" /><F n="limited_qty" l="Omejena količina" /><F n="conditions_text" l="Drugi pogoji" />
      <div className="col-span-2 sm:col-span-4 flex flex-wrap gap-4">
        <C n="regular_price_reliable" l="Redna cena je navedena v letaku" /><C n="loyalty_card" l="S kartico zvestobe" /><C n="weekend_only" l="Vikend akcija" /><C n="private_label" l="Lastna blagovna znamka trgovca" />
      </div>
      <div className="col-span-2 sm:col-span-4 flex flex-wrap gap-2">
        <button name="status" value="published" className="btn btn-brand">Potrdi in objavi</button>
        <button name="status" value={s(o.status)} className="btn btn-ghost">Shrani</button>
        <button name="status" value="rejected" className="btn btn-ghost text-red-700">Zavrni</button>
      </div>
    </form>
  );
}
