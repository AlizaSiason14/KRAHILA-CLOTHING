import type { Order } from "../types"

// Net merchandise revenue; delivery alone never proves payment or refund state.
export function totalSales(orders: Order[]) {
  let cents = 0
  let missing = 0
  let counted = 0
  for (const order of orders) {
    if (
      order.sample ||
      order.id.startsWith("SAMPLE-") ||
      order.status !== "Delivered"
    )
      continue
    const payment = order.paymentStatus?.toLowerCase()
    if (
      ["unpaid", "pending", "failed", "cancelled", "refunded"].includes(
        payment || "",
      )
    )
      continue
    if (payment !== "paid") {
      missing++
      continue
    }
    const refunded = order.refundedSubtotal
    if (
      !Number.isFinite(order.subtotal) ||
      order.subtotal < 0 ||
      refunded === undefined ||
      !Number.isFinite(refunded) ||
      refunded < 0 ||
      refunded > order.subtotal
    ) {
      missing++
      continue
    }
    cents += Math.round(order.subtotal * 100) - Math.round(refunded * 100)
    counted++
  }
  return { amount: missing ? null : cents / 100, missing, counted }
}
