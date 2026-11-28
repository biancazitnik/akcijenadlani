import postgres from "postgres";

const g = globalThis as unknown as { __sql?: ReturnType<typeof postgres> };

export const sql =
  g.__sql ??
  postgres(process.env.DATABASE_URL ?? "postgres://akcije:akcije@localhost:5432/akcije", {
    max: 5,
    prepare: false, // združljivo s Supabase pooler (transaction mode)
    types: { numeric: { to: 1700, from: [1700], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) } },
  });
if (process.env.NODE_ENV !== "production") g.__sql = sql;
