import { OfferBrowser, type SP } from "@/components/OfferBrowser";
export const dynamic = "force-dynamic";
export const metadata = { title: "Primerjava cen" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = { pogled: "primerjalnik", ...(await searchParams) };
  return (
    <div className="wrap py-6">
      <h1 className="text-3xl font-extrabold mb-1">Primerjava cen</h1>
      <p className="text-muted mb-4">
        Izdelki, ki so v akciji v vsaj dveh trgovinah. »Enak izdelek« pomeni isto kodo EAN ali isto znamko, naziv in količino.
        »Podobni izdelki« so primerljivi izdelki različnih znamk, zato jih primerjamo po ceni na kilogram ali liter.
      </p>
      <OfferBrowser base="/primerjava" sp={sp} />
    </div>
  );
}
