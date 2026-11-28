import path from "node:path";

/** Lokalna mapa za originale letakov, strani in izreze. V produkciji: Supabase Storage (STORAGE_PUBLIC_URL). */
export const STORAGE_DIR = process.env.STORAGE_DIR ?? path.join(process.cwd(), "storage");

export function fileUrl(p: string | null | undefined): string | null {
  if (!p) return null;
  if (/^https?:\/\//.test(p)) return p;
  const pub = process.env.NEXT_PUBLIC_STORAGE_URL;
  return pub ? `${pub.replace(/\/$/, "")}/${p}` : `/api/files/${p}`;
}
