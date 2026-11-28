"use client";
import { useEffect, useState } from "react";
import { readList, toggleItem, type ListItem } from "@/lib/list";

export function AddToList({ item }: { item: ListItem }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(readList().some((x) => x.id === item.id)); }, [item.id]);
  return (
    <button type="button" aria-pressed={on} onClick={() => setOn(toggleItem(item))}
      className={`mt-2 text-sm font-semibold rounded-lg px-2 py-1.5 border ${on ? "bg-brand text-white border-brand" : "border-brand text-brand"}`}>
      {on ? "Na seznamu" : "Na seznam"}
    </button>
  );
}
