import Link from "next/link";
import { getSession } from "@/lib/auth";
import { logoutAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Administracija", robots: { index: false } };

const NAV = [["/admin", "Pregled"], ["/admin/pregled", "Ponudbe v pregledu"], ["/admin/letaki", "Letaki"], ["/admin/viri", "Viri"],
  ["/admin/kategorije", "Kategorije"], ["/admin/zgodovina", "Zgodovina sprememb"], ["/admin/napake", "Napake"]] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  return (
    <div className="bg-mist min-h-full">
      {s && (
        <div className="bg-white border-b border-line">
          <div className="wrap flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
            {NAV.map(([h, l]) => <Link key={h} href={h} className="font-semibold hover:text-brand">{l}</Link>)}
            <a href="/api/admin/izvoz" className="font-semibold text-brand">Izvoz v Excel</a>
            <form action={logoutAction} className="ml-auto flex items-center gap-2 text-muted">{s.email} ({s.role === "admin" ? "administrator" : "urednik"})<button className="underline">Odjava</button></form>
          </div>
        </div>
      )}
      <div className="wrap py-6">{children}</div>
    </div>
  );
}
