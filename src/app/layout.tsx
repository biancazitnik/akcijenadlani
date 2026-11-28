import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";

const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "Akcije na dlani", template: "%s · Akcije na dlani" },
  description: "Tedenske akcije živil iz digitalnih letakov slovenskih trgovcev, na enem mestu in primerjane po ceni na kilogram ali liter.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sl" className={figtree.variable}>
      <body className="min-h-screen flex flex-col" style={{ fontFamily: "var(--font-figtree), system-ui, sans-serif" }}>
        <Header />
        <main className="flex-1">{children}</main>
        <footer className="bg-mist mt-16 py-8 text-sm text-muted">
          <div className="wrap grid gap-3 sm:grid-cols-[2fr_1fr]">
            <p>
              Neodvisen projekt, ni povezan s trgovci. Vse cene so prebrane iz digitalnih letakov trgovcev, pri vsaki ponudbi je
              povezava na izvirno stran letaka. Cene se preberejo samodejno in negotove ponudbe pred objavo pregledamo, a napake so mogoče:
              pred nakupom preverite v letaku.
            </p>
            <nav className="flex flex-wrap gap-x-4 gap-y-1 sm:justify-end">
              <a href="/kako-primerjamo">Kako primerjamo</a>
              <a href="/gibanje-cen">Gibanje cen</a>
              <a href="/zasebnost">Zasebnost</a>
              <a href="/admin">Administracija</a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
