import assert from "node:assert/strict";
import test from "node:test";
import { planOptions, planPrice, planTotal } from "./plans.ts";

test("un solo plan: $20.000 al mes, con todo incluido", () => {
  const saved = process.env.PLAN_PRO_PRICE;
  delete process.env.PLAN_PRO_PRICE;
  try {
    assert.equal(planPrice(), 20000);
    assert.equal(planTotal(1), 20000);
    assert.equal(planTotal(6), null, "ya no hay descuentos por varios meses");
    assert.equal(planTotal(3), null);
    assert.deepEqual(planOptions.map((o) => o.months), [1]);
    process.env.PLAN_PRO_PRICE = "abc";
    assert.equal(planPrice(), 20000);
    process.env.PLAN_PRO_PRICE = "25000";
    assert.equal(planTotal(1), 25000);
  } finally {
    if (saved === undefined) delete process.env.PLAN_PRO_PRICE;
    else process.env.PLAN_PRO_PRICE = saved;
  }
});
