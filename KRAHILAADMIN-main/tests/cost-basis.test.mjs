import test from "node:test"
import assert from "node:assert/strict"
import { salesCostBasis } from "../src/lib/cost-basis.ts"
test("approved cost rule weights sales by units and uses selling price without sales", () => {
  assert.equal(
    salesCostBasis(
      [
        { qty: 1, unitPrice: 100 },
        { qty: 3, unitPrice: 200 },
      ],
      999,
    ),
    105,
  )
  assert.equal(salesCostBasis([], 1240), 744)
  assert.equal(salesCostBasis([], 680), 408)
  assert.equal(salesCostBasis([{ qty: -1, unitPrice: 500 }], 100), 60)
  assert.equal(salesCostBasis([]), null)
  assert.equal(salesCostBasis([], 0), 0)
  assert.equal(salesCostBasis([], NaN), null)
})
