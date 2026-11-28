/** Javni URL shranjene datoteke (letak, stran, izrez). Deluje na strežniku in v brskalniku. */
export function fileUrl(p: string | null | undefined): string | null {
  if (!p) return null;
  if (/^https?:\/\//.test(p)) return p;
  const pub = process.env.NEXT_PUBLIC_STORAGE_URL;
  return pub ? `${pub.replace(/\/$/, "")}/${p}` : `/api/files/${p}`;
}
