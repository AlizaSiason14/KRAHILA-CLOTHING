import type { InventoryItem, Order, Product, PurchaseOrder } from "../types"
import { salesCostBasis } from "./cost-basis.ts"

export const HISTORY_SUPPLIER_ID = "00000000-0000-4000-8000-000000002027"

async function draftId(key: string) {
  const digest = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`krahila-catalog-purchase-v1:${key}`),
    ),
  )
  digest[6] = (digest[6] & 15) | 128
  digest[8] = (digest[8] & 63) | 128
  const hex = Array.from(digest.slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export async function catalogPurchaseDrafts(
  products: Product[],
  inventory: InventoryItem[],
  orders: Order[],
  purchases: PurchaseOrder[],
): Promise<PurchaseOrder[]> {
  const sales = orders
    .filter(
      (order) =>
        !order.sample &&
        !order.id.startsWith("SAMPLE-") &&
        order.status === "Delivered",
    )
    .flatMap((order) => order.items)
  const result: PurchaseOrder[] = []
  for (const product of products) {
    const variants = inventory
      .filter((item) => item.productId === product.id)
      .sort((a, b) => a.sku.localeCompare(b.sku))
    if (
      !variants.length ||
      purchases.some(
        (p) =>
          p.supplierId === HISTORY_SUPPLIER_ID &&
          variants.some((v) => v.sku === p.sku),
      )
    )
      continue
    const demand = (variant: InventoryItem) =>
      sales.filter(
        (item) =>
          item.productId === product.id &&
          item.size === variant.size &&
          item.color === variant.color &&
          Number.isSafeInteger(item.qty) &&
          item.qty > 0,
      )
    const variant = [...variants].sort(
      (a, b) =>
        demand(b).reduce((s, i) => s + i.qty, 0) -
        demand(a).reduce((s, i) => s + i.qty, 0),
    )[0]
    const items = demand(variant)
    const quantity =
      items.reduce((sum, item) => sum + item.qty, 0) ||
      Math.max(1, variant.reorderLevel - variant.qty)
    const unitCost = salesCostBasis(items, product.price)
    if (
      !Number.isSafeInteger(quantity) ||
      quantity > 2147483647 ||
      unitCost === null
    )
      continue
    result.push({
      id: await draftId(product.id + ":" + variant.sku),
      supplierId: HISTORY_SUPPLIER_ID,
      sku: variant.sku,
      quantity,
      unitCost,
      createdAt: new Date().toISOString(),
    })
  }
  return result
}
