import type { Order, Product } from "../types"

export type Dataset = "Operational" | "Sample" | "All"

// Dates in exports and charts use one explicit timezone so sorting and filtering agree.
export function orderDay(value: string): string | null {
  const date = new Date(value)
  return Number.isFinite(date.getTime())
    ? date.toISOString().slice(0, 10)
    : null
}

export function filterReportOrders(
  orders: Order[],
  { from = "", through = "", dataset = "Operational" }: {
    from?: string
    through?: string
    dataset?: Dataset
  } = {},
): Order[] {
  return orders
    .filter((order) => {
      const day = orderDay(order.createdAt)
      const sample = order.sample || order.id.startsWith("SAMPLE-")
      return (
        day !== null &&
        (!from || day >= from) &&
        (!through || day <= through) &&
        (dataset === "All" || (dataset === "Sample" ? sample : !sample))
      )
    })
    .sort(
      (a, b) =>
        a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    )
}

export function summarizeOrders(orders: Order[], products: Product[]) {
  const categories = new Map(
    products.map((product) => [product.id, product.category]),
  )
  const collections = new Map<string, {
    units: number
    value: number
  }>()
  const sizes = new Map<string, number>()
  const months = new Map<string, {
    orders: number
    value: number
  }>()
  const statuses = new Map<string, {
    orders: number
    value: number
  }>()
  let value = 0
  let units = 0
  for (const order of orders) {
    const status = statuses.get(order.status) || { orders: 0, value: 0 }
    status.orders++
    status.value += order.total
    statuses.set(order.status, status)
    if (order.status === "Voided") continue
    value += order.total
    const day = orderDay(order.createdAt)
    if (day) {
      const key = day.slice(0, 7)
      const month = months.get(key) || { orders: 0, value: 0 }
      month.orders++
      month.value += order.total
      months.set(key, month)
    }
    for (const item of order.items) {
      units += item.qty
      const size = item.size.trim().toUpperCase() || "UNSPECIFIED"
      sizes.set(size, (sizes.get(size) || 0) + item.qty)
      const category =
        categories.get(item.productId) || "Uncategorized / archived"
      const collection = collections.get(category) || { units: 0, value: 0 }
      collection.units += item.qty
      collection.value += item.qty * item.unitPrice
      collections.set(category, collection)
    }
  }
  return { value, units, collections, sizes, months, statuses }
}

export function chartPeriod(today: string, year = "", month = "") {
  let end = new Date(`${today}T00:00:00Z`)
  let start = new Date(end)
  let label = "30 Days"
  if (year) {
    const number = Number(year)
    const monthIndex = month ? Number(month) - 1 : 0
    start = new Date(Date.UTC(number, monthIndex, 1))
    end = new Date(Date.UTC(number, month ? monthIndex + 1 : 12, 0))
    label = month
      ? new Intl.DateTimeFormat("en", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }).format(start)
      : year
  } else {
    start.setUTCDate(start.getUTCDate() - 29)
  }
  return {
    from: start.toISOString().slice(0, 10),
    through: end.toISOString().slice(0, 10),
    days: Math.round((end.getTime() - start.getTime()) / 86400000) + 1,
    label,
  }
}

export function dailyCategoryTrend(
  orders: Order[],
  products: Product[],
  endDay: string,
  days = 30,
) {
  const end = new Date(`${endDay}T00:00:00Z`)
  const buckets = Array.from({ length: days }, (_, index) => {
    const date = new Date(end)
    date.setUTCDate(date.getUTCDate() - (days - index - 1))
    return {
      day: date.toISOString().slice(0, 10),
      values: {} as Record<string, number>,
    }
  })
  const byDay = new Map(buckets.map((bucket) => [bucket.day, bucket]))
  const categories = new Map(
    products.map((product) => [product.id, product.category]),
  )
  for (const order of orders) {
    if (order.status === "Voided") continue
    const bucket = byDay.get(orderDay(order.createdAt) || "")
    if (!bucket) continue
    for (const item of order.items) {
      const category =
        categories.get(item.productId) || "Uncategorized / archived"
      bucket.values[category] =
        (bucket.values[category] || 0) + item.qty * item.unitPrice
    }
  }
  return buckets
}

export function encodeCsv(rows: (string | number)[][]): string {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value)
          // Prevent spreadsheet formulas, including formulas preceded by whitespace.
          const safe =
            /^\s*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)
              ? `'${text}`
              : text
          return `"${safe.replace(/"/g, '""')}"`
        })
        .join(","),
    )
    .join("\r\n")
}
