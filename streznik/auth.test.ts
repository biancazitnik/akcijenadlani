import { test } from "node:test";
import assert from "node:assert/strict";
import { cookie, hashPassword, readSession, signSession, verifyPassword } from "./auth.ts";

test("geslo", async () => {
  const h = await hashPassword("dolgo-geslo-123", 1000);
  assert.match(h, /^pbkdf2\$1000\$/);
  assert.equal(await verifyPassword("dolgo-geslo-123", h), true);
  assert.equal(await verifyPassword("napacno-geslo", h), false);
  assert.equal(await verifyPassword("x", "scrypt$a$b"), false);
});

test("seja", async () => {
  const s = { email: "a@b.si", role: "admin" as const, exp: Date.now() + 1000 };
  const t = await signSession(s, "skrivnost");
  assert.deepEqual(await readSession(t, "skrivnost"), s);
  assert.equal(await readSession(t, "druga"), null);
  assert.equal(await readSession("x" + t.slice(1), "skrivnost"), null);
  assert.equal(await readSession(t, "skrivnost", Date.now() + 5000), null);
  assert.equal(cookie("a=1; adn=" + t, "adn"), t);
});
