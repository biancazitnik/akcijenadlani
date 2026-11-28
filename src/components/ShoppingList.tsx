"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { readList, writeList, type ListItem } from "@/lib/list";
import { eur } from "@/lib/calc";

type Item = ListItem & { done?: boolean };

export function ShoppingList() {
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => setItems(readList()), []);
  const save = (next: Item[]) => { setItems(next); writeList(next); };
  if (items === null) return null;
  if (!items.length) return (
    <div className="card p-6 text-center">
      <p className="font-semibold">Seznam je prazen.</p>
      <p className="text-sm text-muted mt-1">Pri akciji, ki jo želite kupiti, tapnite »Na seznam«. Tu jih vidite po trgovinah in jih v trgovini obkljukate.</p>
      <Link href="/akcije" className="btn btn-brand mt-4">Na akcije</Link>
    </div>
  );
  const byStore = new Map<string, Item[]>();
  for (const i of items) byStore.set(i.retailer, [...(byStore.get(i.retailer) ?? []), i]);
  return (
    <div className="flex flex-col gap-4">
      {[...byStore.entries()].map(([store, list]) => (
        <section key={store} className="card">
          <h2 className="px-4 py-2 font-extrabold bg-mist rounded-t-xl flex justify-between"><span>{store}</span><span className="num">{eur(list.reduce((s, x) => s + x.price, 0))}</span></h2>
          {list.map((i) => (
            <label key={i.id} className="flex items-center gap-3 px-4 py-3 border-t border-line">
              <input type="checkbox" className="w-5 h-5 accent-[#0f4d34]" checked={!!i.done} onChange={() => save(items.map((x) => x.id === i.id ? { ...x, done: !x.done } : x))} />
              <span className={`flex-1 ${i.done ? "line-through text-muted" : ""}`}>{i.name} <span className="text-sm text-muted">{i.qty}</span></span>
              <span className="num font-bold">{eur(i.price)}</span>
              <button type="button" aria-label={`Odstrani ${i.name}`} className="text-muted px-2" onClick={() => save(items.filter((x) => x.id !== i.id))}>×</button>
            </label>
          ))}
        </section>
      ))}
      <button type="button" className="btn btn-ghost self-start" onClick={() => save(items.filter((x) => !x.done))}>Odstrani obkljukane</button>
    </div>
  );
}
