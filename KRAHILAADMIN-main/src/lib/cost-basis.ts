// Approved reconstruction rule; this does not create supplier receipts or stock.
export function salesCostBasis(
  items: {
    qty: number
    unitPrice: number
  }[],
  sellingPrice?: number,
): number | null {
  const valid = items.filter(
    (item) =>
      Number.isFinite(item.qty) &&
      item.qty > 0 &&
      Number.isFinite(item.unitPrice) &&
      item.unitPrice >= 0,
  )
  const units = valid.reduce((sum, item) => sum + item.qty, 0)
  const price = units
    ? valid.reduce((sum, item) => sum + item.qty * item.unitPrice, 0) / units
    : sellingPrice
  return price !== undefined && Number.isFinite(price) && price >= 0
    ? Math.round(price * 60) / 100
    : null
}
