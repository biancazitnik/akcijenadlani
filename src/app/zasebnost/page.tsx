export const metadata = { title: "Zasebnost" };
export default function Page() {
  return (
    <div className="wrap py-6 max-w-3xl flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold">Zasebnost</h1>
      <p>Za uporabo strani ne potrebujete računa. Ne uporabljamo piškotkov za oglaševanje ali sledenje.</p>
      <p>»Seznam za nakup« je shranjen samo v vašem brskalniku (localStorage) in ga ne pošiljamo na strežnik. Izbrišete ga s praznjenjem seznama ali podatkov brskalnika.</p>
      <p>Iskalne nize shranjujemo brez IP-naslova ali drugih identifikatorjev, samo za prikaz pogostih iskanj, in jih po 90 dneh izbrišemo.</p>
      <p>Za administratorje hranimo e-naslov, zgoščeno geslo in dnevnik sprememb, ki so jih naredili.</p>
    </div>
  );
}
