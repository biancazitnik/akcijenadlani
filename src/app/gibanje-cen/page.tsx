import { storeIndex } from "@/lib/queries";
export const dynamic = "force-dynamic";
export const metadata = { title: "Gibanje cen" };
export default async function Page() {
  const rows = await storeIndex(8);
  const maxIdx = Math.max(1.5, ...rows.map((r) => r.index));
  return (
    <div className="wrap py-6 max-w-4xl">
      <h1 className="text-3xl font-extrabold mb-1">Gibanje cen</h1>
      <p className="text-muted mb-6">Zadnjih 8 tednov. Primerjamo enake izdelke, ki so bili isti teden v akciji v vsaj dveh trgovinah, po ceni na kilogram ali liter. Rednih cen v trgovinah ne poznamo, zato gre samo za akcijske cene iz letakov.</p>
      {rows.length === 0 ? <p className="card p-6 text-muted">Podatkov je še premalo. Graf se napolni po nekaj tednih zajema.</p> : (
        <div className="card p-4 flex flex-col gap-3">
          <h2 className="font-extrabold">Kako daleč od najcenejše</h2>
          {rows.map((r) => (
            <div key={r.retailer} className="grid grid-cols-[110px_1fr_auto] gap-3 items-center text-sm">
              <span className="font-bold">{r.retailer}</span>
              <div className="h-5 bg-mist rounded"><div className="h-5 rounded bg-brand" style={{ width: `${((r.index - 1) / (maxIdx - 1)) * 100 + 2}%` }} /></div>
              <span className="num">{r.index.toFixed(2).replace(".", ",")} · najcenejša {r.wins}× od {r.total}</span>
            </div>
          ))}
          <p className="text-xs text-muted">1,00 pomeni, da je bila trgovina pri vseh primerjanih izdelkih najcenejša; 1,20 pomeni v povprečju 20 % dražja od najcenejše.</p>
        </div>
      )}
    </div>
  );
}
