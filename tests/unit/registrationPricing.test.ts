import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatMoney, registrationPricing, selectionChoices, soldOut } from "../../src/components/registration/registrationPricing.ts";

const adult = { id: "adult", name: "Adult", price: 25, depositAmount: 5, capacity: 10, remainingCapacity: 4 };
const child = { id: "child", name: "Child", price: 10, depositAmount: null, capacity: null, remainingCapacity: null };
const lunch = { id: "lunch", name: "Lunch", price: 3.25, maxQuantity: 3, remainingCapacity: 2 };
const order = {
  types: [adult, child],
  attendeeTypeIds: ["child", "adult", "child"],
  selections: [lunch],
  quantities: { lunch: 2 },
  coupon: null
};

describe("registration pricing", () => {
  it("groups summary lines in attendee order and charges selections in full", () => {
    assert.deepEqual(registrationPricing(order), {
      subtotal: 51.5,
      discountAmount: 0,
      total: 51.5,
      dueNow: 31.5,
      summaryLines: [
        { label: "Child × 2", amount: 20 },
        { label: "Adult × 1", amount: 25 },
        { label: "Lunch × 2", amount: 6.5 }
      ]
    });
  });

  it("rounds the percentage discount and caps deposits at the discounted total", () => {
    const result = registrationPricing({ ...order, coupon: { code: "FAMILY", discountType: "percent", value: 55 } });
    assert.equal(result.discountAmount, 28.33);
    assert.equal(result.total, 23.17);
    assert.equal(result.dueNow, 23.17);
  });

  it("caps a fixed discount at the subtotal", () => {
    const result = registrationPricing({ ...order, coupon: { code: "FREE", discountType: "amount", value: 80 } });
    assert.equal(result.discountAmount, result.subtotal);
    assert.equal(result.total, 0);
    assert.equal(result.dueNow, 0);
  });

  it("ignores unknown types and charges full price when the deposit is outside the ticket price", () => {
    for (const depositAmount of [0, -5, 25, 30]) {
      const result = registrationPricing({ ...order, types: [{ ...adult, depositAmount }], quantities: {} });
      assert.equal(result.total, 25);
      assert.equal(result.dueNow, 25);
      assert.deepEqual(result.summaryLines, [{ label: "Adult × 1", amount: 25 }]);
    }
  });

  it("handles selection-only events, omits zero quantities and respects capacity", () => {
    const quantities = { lunch: 3, snack: 0 };
    const result = registrationPricing({ ...order, attendeeTypeIds: [undefined], types: [], quantities });
    assert.equal(result.total, 9.75);
    assert.deepEqual(selectionChoices(quantities), [{ selectionId: "lunch", quantity: 3 }]);
    assert.equal(soldOut(child), false);
    assert.equal(soldOut({ ...lunch, remainingCapacity: 0 }), true);
  });

  it("keeps currency formatting and the unrecognized-currency fallback", () => {
    assert.equal(formatMoney(12.3, "gbp"), "£12.30");
    assert.equal(formatMoney(12.3, "other"), "$12.30");
  });
});
