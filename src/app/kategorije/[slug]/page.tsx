import { plural, PONUDB } from "@/lib/calc";
import { notFound } from "next/navigation";
import { getCategories } from "@/lib/queries";
import { CategoryTiles } from "@/components/CategoryTiles";
import { OfferBrowser, type SP } from "@/components/OfferBrowser";
export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const { slug } = await params;
  const cats = await getCategories();
  const cat = cats.find((c) => c.slug === slug);
  if (!cat) notFound();
  return (
    <div className="wrap py-6 flex flex-col gap-5">
      <CategoryTiles cats={cats} active={slug} />
      <div>
        <h1 className="text-3xl font-extrabold">{cat.name}</h1>
        <p className="text-muted">{plural(cat.count, PONUDB)}</p>
      </div>
      <OfferBrowser base={`/kategorije/${slug}`} sp={await searchParams} filter={{ category: slug }} showCheapest />
    </div>
  );
}
