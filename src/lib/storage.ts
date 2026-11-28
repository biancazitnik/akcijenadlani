import path from "node:path";

/** Lokalna mapa za originale letakov, strani in izreze. V produkciji: Supabase Storage (STORAGE_PUBLIC_URL). */
export const STORAGE_DIR = process.env.STORAGE_DIR ?? path.join(process.cwd(), "storage");

export { fileUrl } from "./fileurl";
