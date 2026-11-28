// Uporaba: DATABASE_URL=... ADMIN_PASSWORD=... node --experimental-strip-types scripts/create-admin.mjs email@domena.si [admin|editor]
// Geslo se shrani kot PBKDF2-SHA256 (enako, kot ga preverja Worker v streznik/auth.ts).
import postgres from "postgres";
import { hashPassword } from "../streznik/auth.ts";

const [email, role = "admin"] = process.argv.slice(2);
const pw = process.env.ADMIN_PASSWORD ?? "";
if (!email || !email.includes("@")) { console.error("Manjka e-naslov"); process.exit(1); }
if (!["admin", "editor"].includes(role)) { console.error("Vloga je admin ali editor"); process.exit(1); }
if (pw.length < 12) { console.error("ADMIN_PASSWORD mora imeti vsaj 12 znakov"); process.exit(1); }
const hash = await hashPassword(pw);
const sql = postgres(process.env.DATABASE_URL ?? "postgres://akcije:akcije@localhost:5432/akcije");
await sql`insert into admin_users (email, password_hash, role) values (${email.toLowerCase()}, ${hash}, ${role})
  on conflict (email) do update set password_hash = excluded.password_hash, role = excluded.role, failed_attempts = 0, locked_until = null`;
console.log(`Administrator ${email} (${role}) shranjen.`);
await sql.end();
