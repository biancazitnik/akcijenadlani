import { test } from "node:test";
import assert from "node:assert/strict";
import { calc } from "./calc.ts";

test("cena na enoto in popust", () => {
  assert.deepEqual(calc({ promo_price: 0.89, regular_price: 1.19, regular_price_reliable: true, quantity: 1, unit: "l" }),
    { effectivePrice: 0.89, unitPrice: 0.89, unitLabel: "l", discountPct: 25, savings: 0.3 });
  const v = calc({ promo_price: 4.99, multi_buy_pay: 2, multi_buy_get: 3, quantity: 1.5, unit: "l", pack_count: 6 });
  assert.equal(v.discountPct, 33);
  assert.equal(v.unitPrice, 0.37);
  assert.equal(v.savings, 4.99);
  assert.equal(calc({ promo_price: 1.99, quantity: 250, unit: "g", published_discount_pct: 20 }).unitPrice, 7.96);
});
