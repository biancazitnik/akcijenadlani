import { plural, PONUDB } from "@/lib/calc";
import Link from "next/link";
import type { Category } from "@/lib/types";

export function CategoryTiles({ cats, active }: { cats: (Category & { count: number })[]; active?: string }) {
  return (
    <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
      {cats.map((c) => (
        <Link key={c.slug} href={`/kategorije/${c.slug}`}
          className={`card px-3 py-2 hover:border-brand ${active === c.slug ? "border-brand ring-1 ring-brand" : ""}`}>
          <div className="font-semibold text-sm leading-tight">{c.name}</div>
          <div className="text-xs text-muted">{plural(c.count, PONUDB)}</div>
        </Link>
      ))}
    </div>
  );
}
