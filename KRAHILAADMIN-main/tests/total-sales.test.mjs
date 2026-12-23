import test from "node:test"
import assert from "node:assert/strict"
import { totalSales } from "../src/lib/total-sales.ts"
const order = (patch = {}) => ({
  id: "ORD-1",
  status: "Delivered",
  subtotal: 100,
  tax: 12,
  total: 112,
  paymentStatus: "paid",
  refundedSubtotal: 0,
  ...patch,
})
test("total sales uses completed paid merchandise amounts, nets refunds and excludes voids, unpaid, pending and samples", () => {
  const result = totalSales([
    order(),
    order({ refundedSubtotal: 25 }),
    order({ refundedSubtotal: 100 }),
    order({ status: "Voided" }),
    order({ status: "Pending" }),
    order({ paymentStatus: "unpaid" }),
    order({ paymentStatus: "refunded" }),
    order({ id: "SAMPLE-1" }),
    order({ sample: true }),
  ])
  assert.equal(result.amount, 175)
  assert.equal(result.counted, 3)
})
test("missing or invalid settlement/refund data never becomes zero or confirmed sales", () => {
  for (const patch of [
    { paymentStatus: undefined },
    { refundedSubtotal: undefined },
    { refundedSubtotal: NaN },
    { refundedSubtotal: -1 },
    { refundedSubtotal: 101 },
    { subtotal: NaN },
  ])
    assert.equal(totalSales([order(patch)]).amount, null)
  assert.equal(totalSales([]).amount, 0)
  assert.equal(
    totalSales([order({ paymentStatus: undefined }), order()]).amount,
    null,
  )
})
