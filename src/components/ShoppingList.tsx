"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import Link from "next/link";
import { isExpired, onListChange, readList, writeList, type ListItem } from "@/lib/list";
import { eur } from "@/lib/calc";
import { fileUrl } from "@/lib/fileurl";

const cnt = (i: ListItem) => i.count ?? 1;
const sum = (l: ListItem[]) => l.reduce((s, x) => s + x.price * cnt(x), 0);

export function ShoppingList() {
  const [items, setItems] = useState<ListItem[] | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(() => { const sync = () => setItems(readList()); sync(); return onListChange(sync); }, []);
  const save = (next: ListItem[]) => { setItems(next); writeList(next); };
  const patch = (id: number, p: Partial<ListItem>) => items && save(items.map((x) => (x.id === id ? { ...x, ...p } : x)));

  if (items === null) return <div className="card p-6 text-muted">Nalagam seznam …</div>;
  if (!items.length) return (
    <div className="card p-6 text-center">
      <p className="font-semibold">Seznam za nakup je prazen.</p>
      <p className="text-sm text-muted mt-1">Pri akciji, ki jo želite kupiti, tapnite »+ Na seznam za nakup« ali »+« v primerjavi cen. Tu jih vidite razporejene po trgovinah in jih v trgovini obkljukate.</p>
      <div className="flex gap-2 justify-center mt-4"><Link href="/akcije" className="btn btn-brand">Na akcije</Link><Link href="/primerjava" className="btn btn-ghost">Primerjava cen</Link></div>
    </div>
  );

  const open = items.filter((x) => !x.done);
  const saving = open.reduce((s, x) => s + (x.saving ?? 0) * cnt(x), 0);
  const stores = [...new Set(items.map((x) => x.retailer))].sort((a, b) => {
    const left = (s: string) => items.filter((x) => x.retailer === s && !x.done).length;
    return (left(b) > 0 ? 1 : 0) - (left(a) > 0 ? 1 : 0) || a.localeCompare(b, "sl");
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><div className="text-xs text-muted">Izdelkov še za nakup</div><div className="text-2xl font-extrabold num">{open.length}</div></div>
        <div><div className="text-xs text-muted">Trgovine</div><div className="text-2xl font-extrabold num">{new Set(open.map((x) => x.retailer)).size}</div></div>
        <div><div className="text-xs text-muted">Skupaj za plačilo</div><div className="text-2xl font-extrabold num text-brand">{eur(sum(open))}</div></div>
        <div><div className="text-xs text-muted">Prihranek po letakih</div><div className="text-2xl font-extrabold num text-accent">{saving > 0 ? eur(saving) : "–"}</div></div>
      </div>

      {stores.map((store) => {
        const list = items.filter((x) => x.retailer === store).sort((a, b) => Number(!!a.done) - Number(!!b.done));
        const left = list.filter((x) => !x.done);
        return (
          <section key={store} className="card overflow-hidden" aria-label={store}>
            <h2 className={`px-4 py-2.5 flex items-baseline gap-3 ${left.length ? "bg-brand text-white" : "bg-mist text-muted"}`}>
              <span className="font-extrabold text-lg">{store}</span>
              <span className="text-sm opacity-90">{list.length - left.length} od {list.length} kupljeno</span>
              <span className="ml-auto num font-extrabold">{eur(sum(left))}</span>
            </h2>
            {list.map((i) => {
              const expired = isExpired(i);
              return (
                <div key={i.id} className={`flex items-start gap-2 sm:gap-3 px-2 sm:px-3 py-2.5 border-t border-line ${i.done ? "bg-mist/50" : ""}`}>
                  <label className="flex items-center justify-center w-11 h-11 flex-none cursor-pointer">
                    <input type="checkbox" className="w-6 h-6 accent-[#0f4d34]" checked={!!i.done} aria-label={`Kupljeno: ${i.name}`}
                      onChange={() => patch(i.id, { done: !i.done })} />
                  </label>
                  {i.image && <img src={fileUrl(i.image)!} alt="" className={`hidden sm:block w-12 h-12 object-cover rounded flex-none ${i.done ? "opacity-40" : ""}`} />}
                  <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1.5 sm:pt-0 sm:min-h-12">
                    <div className={`basis-full sm:basis-0 sm:flex-1 min-w-0 ${i.done ? "line-through text-muted" : ""}`}>
                      <div className="font-semibold leading-snug">{i.name}</div>
                      <div className="text-xs text-muted">
                        {i.qty}{i.note && <> · <span className="text-accent">{i.note}</span></>}
                        {expired && <> · <span className="text-red-700 font-semibold">akcija je potekla</span></>}
                        {i.href && <> · <Link href={i.href} className="underline">v letaku</Link></>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 ml-auto">
                      {!i.done && (
                        <div className="flex items-center border border-line rounded-lg" role="group" aria-label={`Količina: ${i.name}`}>
                          <button type="button" className="w-9 h-9 text-lg" aria-label="Manj" onClick={() => patch(i.id, { count: Math.max(1, cnt(i) - 1) })}>−</button>
                          <span className="w-6 text-center num font-semibold">{cnt(i)}</span>
                          <button type="button" className="w-9 h-9 text-lg" aria-label="Več" onClick={() => patch(i.id, { count: Math.min(99, cnt(i) + 1) })}>+</button>
                        </div>
                      )}
                      <span className={`num font-bold w-16 text-right whitespace-nowrap ${i.done ? "text-muted" : ""}`}>{eur(i.price * cnt(i))}</span>
                      <button type="button" aria-label={`Odstrani ${i.name}`} className="text-muted w-9 h-9 text-xl" onClick={() => save(items.filter((x) => x.id !== i.id))}>×</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}

      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" className="btn btn-ghost" disabled={open.length === items.length} onClick={() => save(open)}>Odstrani kupljene</button>
        {confirmClear ? (
          <span className="flex gap-2 items-center text-sm">Res izbrišem cel seznam?
            <button type="button" className="btn btn-ghost text-red-700" onClick={() => { save([]); setConfirmClear(false); }}>Da, izbriši</button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmClear(false)}>Prekliči</button>
          </span>
        ) : <button type="button" className="btn btn-ghost" onClick={() => setConfirmClear(true)}>Počisti seznam</button>}
      </div>
    </div>
  );
}
