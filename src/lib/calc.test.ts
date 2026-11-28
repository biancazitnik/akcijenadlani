import { test } from "node:test";
import assert from "node:assert/strict";
import { calcOffer, baseQuantity, normKey } from "./calc.ts";

const base = { regular_price: null, regular_price_reliable: false, published_discount_pct: null, quantity: null, unit: null, pack_count: 1, multi_buy_pay: null, multi_buy_get: null };

test("popust in prihranek iz zanesljive redne cene", () => {
  const c = calcOffer({ ...base, promo_price: 6.99, regular_price: 9.99, regular_price_reliable: true, quantity: 1, unit: "kg" });
  assert.equal(c.discountPct, 30); assert.equal(c.savings, 3); assert.equal(c.unitPrice, 6.99); assert.equal(c.unitLabel, "kg");
});
test("brez zanesljive redne cene ni izračunanega popusta", () => {
  const c = calcOffer({ ...base, promo_price: 1.29, regular_price: 1.99, regular_price_reliable: false });
  assert.equal(c.discountPct, null); assert.equal(c.savings, null);
});
test("objavljeni odstotek se uporabi, ko redne cene ni", () => {
  const c = calcOffer({ ...base, promo_price: 2, published_discount_pct: 25 });
  assert.equal(c.discountPct, 25); assert.equal(c.discountSource, "published"); assert.equal(c.savings, null);
});
test("akcija 2 + 1", () => {
  const c = calcOffer({ ...base, promo_price: 1.5, multi_buy_pay: 2, multi_buy_get: 3, quantity: 1.5, unit: "l" });
  assert.equal(c.effectivePrice, 1); assert.equal(c.discountPct, 33); assert.equal(c.savings, 1.5); assert.equal(c.unitPrice, 0.67);
});
test("večkosovno pakiranje 4 × 150 g", () => {
  const c = calcOffer({ ...base, promo_price: 1.8, quantity: 150, unit: "g", pack_count: 4 });
  assert.equal(c.unitPrice, 3);
});
test("enote", () => {
  assert.deepEqual(baseQuantity(500, "ml"), { qty: 0.5, label: "l" });
  assert.equal(baseQuantity(1, "škatla"), null);
});
test("normKey ignorira šumnike in velikost črk", () => {
  assert.equal(normKey("Ljubljanske mlekarne", "Alpsko MLEKO 3,5 %", 1000, "ml"), normKey("ljubljanske mlekarne", "alpsko mleko 3,5%", 1, "l"));
});
import { plural, displayName } from "./calc.ts";
test("množina", () => {
  assert.equal(plural(1, ["ponudba", "ponudbi", "ponudbe", "ponudb"]), "1 ponudba");
  assert.equal(plural(2, ["ponudba", "ponudbi", "ponudbe", "ponudb"]), "2 ponudbi");
  assert.equal(plural(4, ["ponudba", "ponudbi", "ponudbe", "ponudb"]), "4 ponudbe");
  assert.equal(plural(11, ["ponudba", "ponudbi", "ponudbe", "ponudb"]), "11 ponudb");
  assert.equal(plural(101, ["ponudba", "ponudbi", "ponudbe", "ponudb"]), "101 ponudba");
});
test("prikazno ime", () => {
  assert.equal(displayName("Barcaffe", "Mleta kava Barcaffe"), "Mleta kava Barcaffe");
  assert.equal(displayName("Pilos", "Mleko"), "Pilos Mleko");
});
