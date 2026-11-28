// Zgradi mapo javno/: datoteke spletne strani iz splet/ + podatki in slike iz baze (python -m akcije izvoz).
// Uporaba: DATABASE_URL=... node scripts/gradnja.mjs [--demo]
import { cp, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const out = "javno";
await rm(out, { recursive: true, force: true });
await cp("splet", out, { recursive: true });
const py = process.env.PYTHON ?? "python";
const r = spawnSync(py, ["-m", "akcije", "izvoz", `../${out}`, ...process.argv.slice(2)], { cwd: "worker", stdio: "inherit", env: { ...process.env, PYTHONPATH: "." } });
if (r.status !== 0) process.exit(r.status ?? 1);
console.log("Stran zgrajena v", out);
