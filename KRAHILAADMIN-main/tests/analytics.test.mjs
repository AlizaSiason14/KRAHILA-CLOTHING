import test from "node:test"
import assert from "node:assert/strict"
import {
  chartPeriod,
  dailyCategoryTrend,
  encodeCsv,
  filterReportOrders,
  orderDay,
  summarizeOrders,
} from "../src/lib/analytics.ts"

const products = [
  { id: "p1", category: "Denim" },
  { id: "p2", category: "Tops" },
]
function order(
  id,
  createdAt,
  { status = "Delivered", size = "XS", productId = "p1", sample = false } = {},
) {
  return {
    id,
    createdAt,
    status,
    sample,
    total: 112,
    items: [{ productId, size, qty: 2, unitPrice: 50 }],
  }
}

test("inclusive UTC date filters exclude samples by default and reject invalid dates", () => {
  const records = [
    order("feb", "2026-02-01T00:00:00Z"),
    order("sep", "2026-09-30T23:59:59Z"),
    order("oct", "2026-10-01T00:00:00Z"),
    order("SAMPLE-1", "2026-03-01"),
    order("sample-flag", "2026-03-02", { sample: true }),
    order("invalid", "bad"),
  ]
  assert.deepEqual(
    filterReportOrders(records, {
      from: "2026-02-01",
      through: "2026-09-30",
    }).map((row) => row.id),
    ["feb", "sep"],
  )
  assert.equal(filterReportOrders(records, { dataset: "Sample" }).length, 2)
  assert.equal(filterReportOrders(records, { dataset: "All" }).length, 5)
  assert.equal(orderDay("2026-10-01T01:00:00+08:00"), "2026-09-30")
  assert.equal(orderDay("bad"), null)
})

test("size totals preserve XS and unknown sizes, exclude voids, and separate cancellations", () => {
  const summary = summarizeOrders(
    [
      order("xs", "2026-02-03"),
      order("s", "2026-02-03", { size: "S" }),
      order("m", "2026-02-03", { size: "M", status: "Pending" }),
      order("xxs", "2026-02-03", { size: "XXS" }),
      order("void", "2026-02-03", { status: "Voided" }),
    ],
    products,
  )
  assert.equal(summary.sizes.get("XS"), 2)
  assert.equal(summary.sizes.get("M"), 2)
  assert.equal(summary.sizes.get("XXS"), 2)
  assert.equal(summary.units, 8)
  assert.equal(summary.value, 448)
  assert.equal(summary.statuses.get("Voided").orders, 1)
  assert.equal(summary.statuses.get("Pending").orders, 1)
})

test("date buckets include zero days, use exact dates, and are invariant to row order", () => {
  const records = [
    order("b", "2026-03-01T12:00:00Z"),
    order("a", "2026-02-28T23:00:00Z"),
    order("void", "2026-03-01", { status: "Voided" }),
  ]
  const trend = dailyCategoryTrend(records, products, "2026-03-02", 4)
  assert.deepEqual(
    trend.map((row) => row.day),
    ["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"],
  )
  assert.deepEqual(
    trend.map((row) => row.values.Denim || 0),
    [0, 100, 100, 0],
  )
  assert.deepEqual(
    dailyCategoryTrend([...records].reverse(), products, "2026-03-02", 4),
    trend,
  )
  assert.equal(
    summarizeOrders(records, products).months.get("2026-02").value,
    112,
  )
  assert.equal(
    summarizeOrders(records, products).months.get("2026-03").value,
    112,
  )
})

test("deleted products remain explicitly uncategorized and CSV escapes formulas and quoted text", () => {
  const summary = summarizeOrders(
    [order("old", "2026-02-03", { productId: "deleted" })],
    products,
  )
  assert.equal(summary.collections.get("Uncategorized / archived").value, 100)
  assert.equal(
    encodeCsv([['a,"b"\nnext', " =1+1", "-cmd", "@sum()", "\tformula", 112]]),
    '"a,""b""\nnext","\' =1+1","\'-cmd","\'@sum()","\'\tformula","112"',
  )
})

test("chart periods cover complete UTC years and months, including leap days", () => {
  assert.deepEqual(chartPeriod("2026-12-23"), {
    from: "2026-11-24",
    through: "2026-12-23",
    days: 30,
    label: "30 Days",
  })
  assert.deepEqual(chartPeriod("2026-12-23", "2024", "02"), {
    from: "2024-02-01",
    through: "2024-02-29",
    days: 29,
    label: "February 2024",
  })
  assert.equal(chartPeriod("2026-12-23", "2025", "02").days, 28)
  assert.deepEqual(chartPeriod("2026-12-23", "2024"), {
    from: "2024-01-01",
    through: "2024-12-31",
    days: 366,
    label: "2024",
  })
  assert.equal(chartPeriod("2026-12-23", "2025").days, 365)
  assert.equal(chartPeriod("2026-12-23", "2026", "12").through, "2026-12-31")
  const range = chartPeriod("2026-12-23", "2024", "02")
  const orders = filterReportOrders(
    [
      order("before", "2024-01-31T23:59:59Z"),
      order("inside", "2024-02-29T23:59:59Z"),
      order("after", "2024-03-01T00:00:00Z"),
    ],
    range,
  )
  assert.deepEqual(
    orders.map((order) => order.id),
    ["inside"],
  )
  assert.equal(
    dailyCategoryTrend(orders, products, range.through, range.days).length,
    29,
  )
})
