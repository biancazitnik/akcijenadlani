/* eslint-disable @next/next/no-img-element */
import { fileUrl } from "@/lib/storage";

export function ProductImage({ path, alt, className = "" }: { path: string | null; alt: string; className?: string }) {
  const src = fileUrl(path);
  return (
    <div className={`bg-mist rounded-lg grid place-items-center overflow-hidden ${className}`}>
      {src ? <img src={src} alt={alt} loading="lazy" className="w-full h-full object-contain" />
        : <svg viewBox="0 0 40 40" className="w-1/3 text-line" aria-label="Slika ni na voljo"><rect x="4" y="8" width="32" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="14" cy="17" r="3" fill="currentColor"/><path d="M6 30l10-9 7 6 5-4 8 7" fill="none" stroke="currentColor" strokeWidth="2"/></svg>}
    </div>
  );
}
