import { notFound } from "next/navigation";
import Link from "next/link";
import { getProduct, weeklyMin } from "@/lib/queries";
import { eur, formatQty, displayName, plural, TRGOVIN } from "@/lib/calc";
import { ProductImage } from "@/components/ProductImage";
import { PriceChart } from "@/components/PriceChart";
import { SourceLink, Validity, Conditions } from "@/components/OfferCard";
import { AddToList } from "@/components/AddToList";
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const data = await getProduct(Number((await params).id));
  if (!data) notFound();
  const { product, history } = data;
  const today = new Date().toISOString().slice(0, 10);
  const current = history.filter((o) => !o.valid_to || o.valid_to.toString().slice(0, 10) >= today)
    .sort((a, b) => (a.calc.unitPrice ?? a.calc.effectivePrice) - (b.calc.unitPrice ?? b.calc.effectivePrice));
  const exact = current.filter((o) => o.product_id === product.id);
  const similar = current.filter((o) => o.product_id !== product.id);
  const best = exact[0] ?? current[0];
  const unit = best?.calc.unitLabel ?? "kg";
  const weeks = weeklyMin(history.filter((o) => o.product_id === product.id));
  const last4 = history.filter((o) => o.product_id === product.id && o.valid_from && Date.now() - new Date(o.valid_from).getTime() < 28 * 864e5);
  const min4 = last4.reduce((m, o) => (o.calc.unitPrice != null && o.calc.unitPrice < (m?.calc.unitPrice ?? Infinity) ? o : m), undefined as (typeof last4)[number] | undefined);
  const freq = new Map<string, number>();
  for (const w of weeks) for (const r of Object.keys(w.prices)) freq.set(r, (freq.get(r) ?? 0) + 1);
  const most = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];

  return (
    <div className="wrap py-6 flex flex-col gap-6">
      <nav className="text-sm text-muted"><Link href="/akcije">Akcije</Link> › {product.category_slug && <><Link href={`/kategorije/${product.category_slug}`}>{product.category_name}</Link> › </>}{product.name}</nav>
      <h1 className="text-3xl font-extrabold">{displayName(product.brand, product.name)}</h1>
      {best ? (
        <section className="card p-4 grid gap-4 sm:grid-cols-[180px_1fr] items-center border-brand border-2">
          <ProductImage path={best.image_path} alt={best.name} className="aspect-square" />
          <div>
            <div className="text-sm text-muted">Najceneje ta teden</div>
            <div className="text-xs font-bold uppercase mt-1">{best.retailer_name}</div>
            <div className="text-4xl font-extrabold text-brand num">{best.calc.unitPrice != null ? `${eur(best.calc.unitPrice)}/${unit}` : eur(best.promo_price)}</div>
            <div className="text-sm">{best.name}, {formatQty(best.quantity, best.unit, best.pack_count)} · {eur(best.promo_price)} · <Validity o={best} /></div>
            <Conditions o={best} />
            <div className="mt-1"><SourceLink o={best} /></div>
            <AddToList item={{ id: best.id, name: best.name, retailer: best.retailer_name, price: best.promo_price, qty: formatQty(best.quantity, best.unit, best.pack_count), validTo: best.valid_to, image: best.image_path }} />
          </div>
        </section>
      ) : <p className="card p-4 text-muted">Ta teden ni v akciji v nobeni trgovini.</p>}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section>
          <h2 className="text-xl font-extrabold mb-2">Gibanje cene</h2>
          <PriceChart data={weeks} unit={unit} />
          <p className="text-xs text-muted mt-1">Samo akcijske cene iz letakov. Teden brez točke: trgovina izdelka ni imela v letaku.</p>
        </section>
        <aside className="card p-4 flex flex-col gap-3 text-sm">
          <h2 className="text-lg font-extrabold">Na kratko</h2>
          {min4 && <div><div className="text-muted">Najnižja cena v zadnjih 4 tednih</div><div className="font-bold num">{eur(min4.calc.unitPrice)}/{unit} · {min4.retailer_name}</div></div>}
          <div><div className="text-muted">Ta teden v akciji</div><div className="font-bold">{plural(new Set(exact.map((o) => o.retailer_name)).size, TRGOVIN)}</div></div>
          {most && <div><div className="text-muted">Najpogosteje v akciji</div><div className="font-bold">{most[0]}, {most[1]} od {weeks.length} {weeks.length === 1 ? "tedna" : "tednov"}</div></div>}
          {product.ean && <div><div className="text-muted">EAN</div><div className="num">{product.ean}</div></div>}
        </aside>
      </div>

      {[["Ta teden po trgovinah", exact], ["Podobni izdelki drugih znamk", similar]].map(([title, list]) => (list as typeof current).length > 0 && (
        <section key={title as string}>
          <h2 className="text-xl font-extrabold mb-2">{title as string}</h2>
          <div className="card divide-y divide-line">
            {(list as typeof current).map((o) => (
              <div key={o.id} className="flex gap-3 items-center p-3">
                <ProductImage path={o.image_path} alt={o.name} className="w-14 h-14 flex-none" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold uppercase">{o.retailer_name}</div>
                  <div className="font-semibold">{displayName(o.brand, o.name)}</div>
                  <div className="text-xs text-muted">{formatQty(o.quantity, o.unit, o.pack_count)} · <Validity o={o} /> · <SourceLink o={o} /></div>
                </div>
                <div className="text-right num"><div className="font-extrabold">{eur(o.promo_price)}</div>{o.calc.unitPrice != null && <div className="text-xs text-muted">{eur(o.calc.unitPrice)}/{o.calc.unitLabel}</div>}</div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
