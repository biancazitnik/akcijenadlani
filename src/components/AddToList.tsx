"use client";
import { useEffect, useState } from "react";
import { onListChange, readList, toggleItem, type ListItem } from "@/lib/list";

export function AddToList({ item, compact = false }: { item: ListItem; compact?: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(readList().some((x) => x.id === item.id));
    sync();
    return onListChange(sync);
  }, [item.id]);
  const label = on ? `${item.name} je na seznamu za nakup, odstrani` : `Dodaj ${item.name} na seznam za nakup`;
  if (compact) return (
    <button type="button" aria-pressed={on} aria-label={label} title={on ? "Na seznamu" : "Na seznam"} onClick={() => setOn(toggleItem(item))}
      className={`inline-flex items-center justify-center w-8 h-8 rounded-full border text-base font-bold leading-none ${on ? "bg-brand text-white border-brand" : "border-brand text-brand hover:bg-brand-soft"}`}>
      {on ? "✓" : "+"}
    </button>
  );
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={() => setOn(toggleItem(item))}
      className={`mt-2 text-sm font-semibold rounded-lg px-2 py-1.5 border ${on ? "bg-brand text-white border-brand" : "border-brand text-brand"}`}>
      {on ? "✓ Na seznamu" : "+ Na seznam za nakup"}
    </button>
  );
}

export function ListCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const sync = () => setN(readList().filter((x) => !x.done).length);
    sync();
    return onListChange(sync);
  }, []);
  if (!n) return null;
  return <span className="ml-1 inline-flex min-w-5 h-5 px-1 items-center justify-center rounded-full bg-accent text-white text-xs font-bold num" aria-label={`${n} za nakup`}>{n}</span>;
}
