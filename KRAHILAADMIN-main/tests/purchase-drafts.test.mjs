import test from "node:test"
import assert from "node:assert/strict"
import {
  catalogPurchaseDrafts,
  HISTORY_SUPPLIER_ID,
} from "../src/lib/purchase-drafts.ts"
const products = [{ id: "p1", price: 100 }]
const inventory = [
  {
    sku: "SKU-M",
    productId: "p1",
    size: "M",
    color: "Green",
    qty: 20,
    reorderLevel: 5,
  },
  {
    sku: "SKU-L",
    productId: "p1",
    size: "L",
    color: "Green",
    qty: 2,
    reorderLevel: 5,
  },
]
const order = (id, status, size, qty, unitPrice) => ({
  id,
  status,
  items: [{ productId: "p1", size, color: "Green", qty, unitPrice }],
})
test("catalog purchases use valid delivered demand, 60% weighted cost, stable IDs and leave inputs unchanged", async () => {
  const orders = [
    order("A", "Delivered", "L", 2, 100),
    order("B", "Delivered", "L", 3, 200),
    order("SAMPLE-1", "Delivered", "M", 999, 999),
    order("V", "Voided", "M", 999, 999),
    order("P", "Pending", "M", 999, 999),
  ]
  const before = JSON.stringify({ products, inventory, orders })
  const first = await catalogPurchaseDrafts(products, inventory, orders, [])
  assert.equal(first.length, 1)
  assert.equal(first[0].sku, "SKU-L")
  assert.equal(first[0].quantity, 5)
  assert.equal(first[0].unitCost, 96)
  assert.equal(first[0].receivedAt, undefined)
  assert.match(first[0].id, /^[0-9a-f-]{36}$/)
  assert.equal(
    (await catalogPurchaseDrafts(products, inventory, orders, []))[0].id,
    first[0].id,
  )
  assert.deepEqual(
    await catalogPurchaseDrafts(products, inventory, orders, first),
    [],
  )
  assert.equal(JSON.stringify({ products, inventory, orders }), before)
  assert.equal(first[0].supplierId, HISTORY_SUPPLIER_ID)
})
test("catalog-only records use current selling price and skip unavailable products", async () => {
  const result = await catalogPurchaseDrafts(products, inventory, [], [])
  assert.equal(result[0].quantity, 3)
  assert.equal(result[0].unitCost, 60)
  assert.deepEqual(await catalogPurchaseDrafts(products, [], [], []), [])
  assert.deepEqual(
    await catalogPurchaseDrafts([{ id: "p1", price: NaN }], inventory, [], []),
    [],
  )
})
