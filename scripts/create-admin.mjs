// Uporaba: DATABASE_URL=... ADMIN_PASSWORD=... node scripts/create-admin.mjs email@domena.si [admin|editor]
import postgres from "postgres";
import { randomBytes, scryptSync } from "node:crypto";

const [email, role = "admin"] = process.argv.slice(2);
const pw = process.env.ADMIN_PASSWORD ?? "";
if (!email) { console.error("Manjka e-naslov"); process.exit(1); }
if (pw.length < 12) { console.error("ADMIN_PASSWORD mora imeti vsaj 12 znakov"); process.exit(1); }
const salt = randomBytes(16);
const hash = `scrypt$${salt.toString("base64")}$${scryptSync(pw, salt, 64).toString("base64")}`;
const sql = postgres(process.env.DATABASE_URL ?? "postgres://akcije:akcije@localhost:5432/akcije");
await sql`insert into admin_users (email, password_hash, role) values (${email}, ${hash}, ${role})
  on conflict (email) do update set password_hash = excluded.password_hash, role = excluded.role`;
console.log(`Administrator ${email} (${role}) shranjen.`);
await sql.end();
