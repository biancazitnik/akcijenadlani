// Izvede vse še neizvedene migracije iz db/migrations po vrsti.
import postgres from "postgres";
import { readdir, readFile } from "node:fs/promises";

const sql = postgres(process.env.DATABASE_URL ?? "postgres://akcije:akcije@localhost:5432/akcije");
await sql`create table if not exists schema_migrations (name text primary key, at timestamptz default now())`;
const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
const files = (await readdir("db/migrations")).filter((f) => f.endsWith(".sql")).sort();
for (const f of files) {
  if (done.has(f)) continue;
  const body = await readFile(`db/migrations/${f}`, "utf8");
  await sql.begin(async (tx) => {
    await tx.unsafe(body);
    await tx`insert into schema_migrations (name) values (${f})`;
  });
  console.log("izvedeno:", f);
}
await sql.end();
