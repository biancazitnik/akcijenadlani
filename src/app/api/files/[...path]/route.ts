import { readFile } from "node:fs/promises";
import path from "node:path";
import { STORAGE_DIR } from "@/lib/storage";

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf" };

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await params;
  const full = path.resolve(STORAGE_DIR, ...parts);
  if (!full.startsWith(path.resolve(STORAGE_DIR) + path.sep)) return new Response("Ni dovoljeno", { status: 403 });
  try {
    const data = await readFile(full);
    return new Response(new Uint8Array(data), { headers: { "content-type": TYPES[path.extname(full).toLowerCase()] ?? "application/octet-stream", "cache-control": "public, max-age=86400" } });
  } catch {
    return new Response("Ni najdeno", { status: 404 });
  }
}
