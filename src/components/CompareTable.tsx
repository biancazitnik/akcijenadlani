import Link from "next/link";
import { eur, formatQty } from "@/lib/calc";
import type { CompareRow } from "@/lib/queries";
import type { Retailer } from "@/lib/types";
import { ProductImage } from "./ProductImage";
import { EmptyState, OwnLabel } from "./OfferCard";
import { AddToList } from "./AddToList";
import { toListItem } from "@/lib/list";

export function CompareTable({ rows, retailers }: { rows: CompareRow[]; retailers: Retailer[] }) {
  if (!rows.length) return <EmptyState text="Ni izdelkov, ki bi bili v akciji v vsaj dveh trgovinah." />;
  const cols = retailers.filter((r) => rows.some((row) => row.byRetailer[r.slug]));
  return (
    <div className="overflow-x-auto card">
      <table className="tbl">
        <thead>
          <tr><th>Izdelek</th>{cols.map((r) => <th key={r.slug}>{r.name}</th>)}<th>Najboljša cena/enoto</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td>
                <div className="flex gap-3 items-center min-w-[220px]">
                  <ProductImage path={row.image} alt={row.title} className="w-14 h-14 flex-none" />
                  <div>
                    {row.productId ? <Link href={`/izdelek/${row.productId}`} className="font-semibold hover:underline">{row.title}</Link> : <span className="font-semibold">{row.title}</span>}
                    <div className={`text-xs w-max rounded px-1.5 mt-0.5 ${row.match === "exact" ? "bg-brand text-white" : "border border-dashed border-muted text-muted"}`}>
                      {row.match === "exact" ? "enak izdelek" : "podobni izdelki različnih znamk in lastnih znamk"}
                    </div>
                  </div>
                </div>
              </td>
              {cols.map((r) => {
                const o = row.byRetailer[r.slug];
                if (!o) return <td key={r.slug} className="text-muted text-sm">ni v akciji</td>;
                const best = o.id === row.best.id;
                return (
                  <td key={r.slug} className="num">
                    <span className="flex items-center gap-1.5">
                      <Link href={`/letak/${o.flyer_id}/${o.page_no}?ponudba=${o.id}`} className={best ? "font-extrabold text-brand" : ""}>{eur(o.promo_price)}</Link>
                      <AddToList item={toListItem(o)} compact />
                    </span>
                    {best && <span className="block text-[11px] font-bold bg-accent text-white rounded px-1 w-max">najceneje</span>}
                    {row.match === "similar" && <span className="block text-xs text-muted max-w-[140px] whitespace-normal">{o.brand ?? o.name}</span>}
                    <OwnLabel o={o} className="block mt-0.5" />
                    <span className="block text-xs text-muted">{formatQty(o.quantity, o.unit, o.pack_count)}</span>
                  </td>
                );
              })}
              <td className="num font-semibold">{row.best.calc.unitPrice != null ? `${eur(row.best.calc.unitPrice)}/${row.best.calc.unitLabel}` : eur(row.best.calc.effectivePrice)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
