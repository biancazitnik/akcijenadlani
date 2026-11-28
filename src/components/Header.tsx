import Link from "next/link";
import { ListCount } from "./AddToList";

const NAV = [
  ["/", "Domov"], ["/akcije", "Akcije"], ["/top-20", "TOP 20"], ["/trgovine", "Trgovine"],
  ["/kategorije", "Kategorije"], ["/primerjava", "Primerjava cen"], ["/gibanje-cen", "Gibanje cen"], ["/seznam", "Seznam za nakup"],
] as const;

export function Header() {
  return (
    <header className="bg-brand text-white sticky top-0 z-20">
      <div className="wrap flex items-center gap-x-5 gap-y-1 py-3 flex-wrap">
        <Link href="/" className="text-lg font-extrabold mr-auto tracking-tight">Akcije na dlani</Link>
        <nav className="flex gap-x-4 gap-y-1 text-sm flex-wrap overflow-x-auto">
          {NAV.map(([href, label]) => <Link key={href} href={href} className="hover:underline whitespace-nowrap">{label}{href === "/seznam" && <ListCount />}</Link>)}
        </nav>
        <form action="/iskanje" className="hidden md:block">
          <input name="q" placeholder="Iskanje …" aria-label="Iskanje izdelkov" className="rounded-lg px-3 py-1.5 bg-white text-ink w-40 text-sm" />
        </form>
      </div>
    </header>
  );
}
