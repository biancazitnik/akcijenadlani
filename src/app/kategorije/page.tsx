import { getCategories } from "@/lib/queries";
import { CategoryTiles } from "@/components/CategoryTiles";
export const dynamic = "force-dynamic";
export const metadata = { title: "Kategorije" };
export default async function Page() {
  return (
    <div className="wrap py-6">
      <h1 className="text-3xl font-extrabold mb-4">Kategorije</h1>
      <CategoryTiles cats={await getCategories()} />
    </div>
  );
}
