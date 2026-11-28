import { OfferBrowser, type SP } from "@/components/OfferBrowser";
export const dynamic = "force-dynamic";
export const metadata = { title: "Aktualne tedenske akcije" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  return (
    <div className="wrap py-6">
      <h1 className="text-3xl font-extrabold mb-4">Aktualne tedenske akcije</h1>
      <OfferBrowser base="/akcije" sp={sp} />
    </div>
  );
}
