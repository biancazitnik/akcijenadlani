import Link from "next/link";
import { eur, formatDate, formatQty, displayName } from "@/lib/calc";
import type { Offer } from "@/lib/queries";
import { ProductImage } from "./ProductImage";
import { AddToList } from "./AddToList";

export function OwnLabel({ o, className = "" }: { o: { private_label?: boolean }; className?: string }) {
  return o.private_label ? <span className={`text-[11px] font-semibold border border-brand text-brand rounded px-1 w-max ${className}`}>lastna znamka</span> : null;
}

export function Conditions({ o }: { o: Offer }) {
  const c: string[] = [];
  if (o.multi_buy_pay && o.multi_buy_get) c.push(`${o.multi_buy_pay} + ${o.multi_buy_get - o.multi_buy_pay}`);
  if (o.loyalty_card) c.push("s kartico zvestobe");
  if (o.weekend_only) c.push("vikend akcija");
  if (o.limited_qty) c.push(`omejena količina: ${o.limited_qty}`);
  if (!c.length && !o.conditions_text) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {c.map((x) => <span key={x} className="text-xs border border-accent text-accent rounded px-1.5">{x}</span>)}
      {o.conditions_text && <span className="text-xs text-muted">{o.conditions_text}</span>}
    </div>
  );
}

export function Validity({ o }: { o: Offer }) {
  if (!o.valid_from && !o.valid_to) return null;
  if (o.valid_from && new Date(o.valid_from) > new Date()) return <>od {formatDate(o.valid_from)} do {formatDate(o.valid_to)}</>;
  return <>do {formatDate(o.valid_to)}</>;
}

export function SourceLink({ o }: { o: Offer }) {
  return (
    <Link href={`/letak/${o.flyer_id}/${o.page_no}?ponudba=${o.id}`} className="text-xs text-brand underline">
      {o.retailer_name}: {o.flyer_title ?? "letak"}, str. {o.page_no}
    </Link>
  );
}

export function OfferCard({ o, lowest4w = false }: { o: Offer; lowest4w?: boolean }) {
  const { calc } = o;
  return (
    <article className="card p-3 flex flex-col gap-1 relative">
      {calc.discountPct != null && <span className="badge-off absolute top-2 right-2 z-10">−{calc.discountPct} %</span>}
      <Link href={o.product_id ? `/izdelek/${o.product_id}` : `/letak/${o.flyer_id}/${o.page_no}?ponudba=${o.id}`}>
        <ProductImage path={o.image_path} alt={o.name} className="aspect-[4/3] mb-1" />
      </Link>
      <div className="text-xs font-bold uppercase tracking-wide" style={{ letterSpacing: ".02em" }}>{o.retailer_name}</div>
      <div className="text-2xl font-extrabold num">{eur(o.promo_price)}</div>
      {calc.savings != null && calc.discountSource === "regular" ? (
        <div className="text-sm"><s className="text-muted">{eur(o.regular_price)}</s> <span className="text-accent font-bold">prihranek {eur(calc.savings)}</span></div>
      ) : calc.discountSource === "multibuy" ? (
        <div className="text-sm text-accent font-bold">prihranek {eur(calc.savings)} ob nakupu {o.multi_buy_get} kosov</div>
      ) : null}
      <h3 className="font-semibold leading-snug">{displayName(o.brand, o.name)}</h3>
      <OwnLabel o={o} />
      <div className="text-sm text-muted">
        {formatQty(o.quantity, o.unit, o.pack_count)}
        {calc.unitPrice != null && <> · <span className="num">{eur(calc.unitPrice)}/{calc.unitLabel}</span></>}
        {" · "}<Validity o={o} />
      </div>
      <Conditions o={o} />
      {lowest4w && <span className="text-xs bg-brand text-white rounded px-1.5 w-max">najceneje v 4 tednih</span>}
      <div className="mt-auto pt-1"><SourceLink o={o} /></div>
      <AddToList item={{ id: o.id, name: displayName(o.brand, o.name), retailer: o.retailer_name, price: o.promo_price, qty: formatQty(o.quantity, o.unit, o.pack_count), validTo: o.valid_to, image: o.image_path }} />
    </article>
  );
}

export function OfferGrid({ offers, lowest }: { offers: Offer[]; lowest?: Set<number> }) {
  if (!offers.length) return <EmptyState />;
  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {offers.map((o) => <OfferCard key={o.id} o={o} lowest4w={lowest?.has(o.id)} />)}
    </div>
  );
}

export function EmptyState({ text = "Ni ponudb za izbrane filtre." }: { text?: string }) {
  return (
    <div className="card p-8 text-center text-muted">
      <p className="font-semibold text-ink">{text}</p>
      <p className="text-sm mt-1">Ponudbe se prikažejo, ko je letak zajet, prepoznan in potrjen v administraciji.</p>
    </div>
  );
}
