import Link from "next/link";

export function SearchHero({ popular, defaultValue = "" }: { popular: string[]; defaultValue?: string }) {
  return (
    <div>
      <form action="/iskanje" className="flex gap-2">
        <input name="q" defaultValue={defaultValue} placeholder="Kaj rabiš? mleko, kava, piščanec …" aria-label="Iskanje izdelkov"
          className="flex-1 min-w-0 border-2 border-ink rounded-xl px-4 py-3 bg-white text-ink" />
        <button className="btn btn-primary">Najdi najceneje</button>
      </form>
      <div className="flex gap-2 flex-wrap items-center mt-3 text-sm">
        <span className="opacity-80">Pogosto iščejo:</span>
        {popular.map((p) => <Link key={p} href={`/iskanje?q=${encodeURIComponent(p)}`} className="chip text-ink">{p}</Link>)}
      </div>
    </div>
  );
}
