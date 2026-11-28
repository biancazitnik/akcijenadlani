// Poišče ali ustvari Cloudflare Hyperdrive povezavo do baze in njen id vpiše v wrangler.jsonc.
// Uporaba (GitHub Actions): CLOUDFLARE_API_TOKEN=... DATABASE_URL=... node scripts/hyperdrive.mjs
// Če je nastavljen HYPERDRIVE_DATABASE_URL (npr. Supabase »Direct connection«), Hyperdrive uporabi tega.
import { readFile, writeFile } from "node:fs/promises";

const NAME = "akcije-na-dlani";
const token = process.env.CLOUDFLARE_API_TOKEN;
const conn = process.env.HYPERDRIVE_DATABASE_URL || process.env.DATABASE_URL;
if (!token || !conn) { console.error("Manjka CLOUDFLARE_API_TOKEN ali DATABASE_URL"); process.exit(1); }

async function cf(path, init = {}) {
  const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...init.headers },
  });
  const j = await r.json();
  if (!j.success) throw new Error(`Cloudflare ${path}: ${JSON.stringify(j.errors)}`);
  return j.result;
}

let account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!account) {
  const accounts = await cf("/accounts");
  if (accounts.length !== 1) throw new Error("Ključ ima dostop do več računov; nastavite CLOUDFLARE_ACCOUNT_ID");
  account = accounts[0].id;
}

const u = new URL(conn);
const origin = {
  scheme: "postgresql", host: u.hostname, port: Number(u.port || 5432), database: decodeURIComponent(u.pathname.slice(1) || "postgres"),
  user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
};
const configs = await cf(`/accounts/${account}/hyperdrive/configs`);
let hd = configs.find((c) => c.name === NAME);
if (!hd) {
  hd = await cf(`/accounts/${account}/hyperdrive/configs`, { method: "POST", body: JSON.stringify({ name: NAME, origin }) });
  console.log("Hyperdrive ustvarjen:", hd.id);
} else if (hd.origin.host !== origin.host || hd.origin.user !== origin.user || hd.origin.database !== origin.database || hd.origin.port !== origin.port) {
  hd = await cf(`/accounts/${account}/hyperdrive/configs/${hd.id}`, { method: "PATCH", body: JSON.stringify({ origin }) });
  console.log("Hyperdrive posodobljen:", hd.id);
} else {
  console.log("Hyperdrive obstaja:", hd.id);
}
const cfg = await readFile("wrangler.jsonc", "utf8");
await writeFile("wrangler.jsonc", cfg.replace(/"id": "[^"]*"/, `"id": "${hd.id}"`));
