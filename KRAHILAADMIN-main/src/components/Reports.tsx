import { useState } from "react"
import {
  dailyCategoryTrend,
  encodeCsv,
  filterReportOrders,
  summarizeOrders,
  type Dataset,
} from "../lib/analytics"
import { formatMoney, useStore } from "../store"
import { Bar, Card, Field } from "./ui"

const reports = [
  "Sales & Rev Reports",
  "Collection Performance",
  "Seasonal Trends",
  "Returns & Defect Analysis",
  "Size Demands Analytics",
] as const
type Report = typeof reports[number]
const colors = ["#006b47", "#3c3b6e", "#d96900", "#7c3f65", "#386d89"]

export function Reports({ notify }: { notify: (message: string) => void }) {
  const { orders, products, settings, ordersLoading, ordersError } = useStore()
  const [report, setReport] = useState<Report>(reports[0])
  const [from, setFrom] = useState("")
  const [through, setThrough] = useState("")
  const [dataset, setDataset] = useState<Dataset>("Operational")
  const [exporting, setExporting] = useState(false)
  const invalidRange = Boolean(from && through && from > through)
  const filtered = invalidRange
    ? []
    : filterReportOrders(orders, { from, through, dataset })
  const summary = summarizeOrders(filtered, products)
  const money = (amount: number) => formatMoney(amount, settings.currencySymbol)
  const voids = summary.statuses.get("Voided")?.orders || 0
  const pending = summary.statuses.get("Pending")?.orders || 0
  const endDay =
    through ||
    filtered[filtered.length - 1]?.createdAt.slice(0, 10) ||
    new Date().toISOString().slice(0, 10)
  const trend = dailyCategoryTrend(filtered, products, endDay)
  const collections = [...summary.collections].sort(
    (a, b) => b[1].value - a[1].value,
  )
  const series = collections.slice(0, 5)
  const maxTrend = Math.max(
    1,
    ...trend.flatMap((bucket) => Object.values(bucket.values)),
  )
  const sizes = [...summary.sizes].sort((a, b) => {
    const order = ["XS", "S", "M", "L", "XL", "XXL"]
    return (
      (order.indexOf(a[0]) < 0 ? 99 : order.indexOf(a[0])) -
        (order.indexOf(b[0]) < 0 ? 99 : order.indexOf(b[0])) ||
      a[0].localeCompare(b[0])
    )
  })

  let headers: string[]
  let rows: (string | number)[][]
  switch (report) {
    case "Collection Performance":
      headers = ["Collection", "Units", "Item value before tax"]
      rows = collections.map(([name, value]) => [
        name,
        value.units,
        value.value.toFixed(2),
      ])
      break
    case "Seasonal Trends":
      headers = ["Month (UTC)", "Non-void orders", "Order value including tax"]
      rows = [...summary.months]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, value]) => [month, value.orders, value.value.toFixed(2)])
      break
    case "Returns & Defect Analysis":
      headers = ["Order ID", "Date (UTC)", "Customer", "Status", "Voided value"]
      rows = filtered
        .filter((order) => order.status === "Voided")
        .map((order) => [
          order.id,
          order.createdAt,
          order.customerName,
          order.status,
          order.total.toFixed(2),
        ])
      break
    case "Size Demands Analytics":
      headers = ["Size", "Units", "Share (%)"]
      rows = sizes.map(([size, quantity]) => [
        size,
        quantity,
        summary.units ? ((quantity / summary.units) * 100).toFixed(1) : "0.0",
      ])
      break
    default:
      headers = [
        "Order ID",
        "Date (UTC)",
        "Customer",
        "Channel",
        "Status",
        "Payment method",
        "Subtotal",
        "Tax",
        "Total",
        "Dataset",
      ]
      rows = filtered.map((order) => [
        order.id,
        order.createdAt,
        order.customerName,
        order.channel,
        order.status,
        order.paymentMethod,
        order.subtotal.toFixed(2),
        order.tax.toFixed(2),
        order.total.toFixed(2),
        order.sample || order.id.startsWith("SAMPLE-")
          ? "Sample"
          : "Operational",
      ])
  }

  const notes = [
    `Dataset: ${dataset}. Date range (UTC): ${from || "earliest"} through ${through || "latest"}.`,
    `Non-void order value: ${money(summary.value)}. Pending orders: ${pending}. Voided orders: ${voids}.`,
    "Order values do not confirm payment settlement. Separate payment and refund records are required.",
    report === "Returns & Defect Analysis"
      ? "Voids are cancellations. Returns, refunds and defect reasons are not recorded in this dataset."
      : "Collection and size metrics exclude voids. Collections use current product categories; archived products are identified separately.",
  ]

  function exportCsv() {
    const content = encodeCsv([
      ["Report", report],
      ["Dataset", dataset],
      ["From (UTC)", from],
      ["Through (UTC)", through],
      ["Currency", settings.currencySymbol],
      ["Payment settlement", "Unverified"],
      [],
      headers,
      ...rows,
    ])
    const url = URL.createObjectURL(
      new Blob([content], { type: "text/csv;charset=utf-8" }),
    )
    const link = document.createElement("a")
    link.href = url
    link.download = `krahila-${report.toLowerCase().replace(/[^a-z]+/g, "-")}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    notify("Filtered report exported as CSV.")
  }

  async function exportPdf() {
    if (exporting) return
    setExporting(true)
    try {
      const { jsPDF } = await import("jspdf")
      const pdf = new jsPDF()
      // The built-in PDF font supports Latin text. Preserve full Unicode in CSV.
      const printable = (value: string) =>
        value.replace(/₱/g, "PHP ").replace(/[^\x20-\x7e\xa0-\xff]/g, "?")
      let y = 18
      const line = (text: string, size = 10) => {
        pdf.setFontSize(size)
        for (const part of pdf.splitTextToSize(printable(text), 176)) {
          if (y > 277) {
            pdf.addPage()
            y = 18
          }
          pdf.text(part, 17, y)
          y += size * 0.45 + 2
        }
      }
      line(settings.brandName, 16)
      line(report, 13)
      line(`Generated ${new Date().toISOString()}`)
      notes.forEach((note) => line(note))
      y += 4
      line(headers.join(" | "))
      for (const row of rows) line(row.join(" | "))
      if (!rows.length) line("No matching records.")
      pdf.save("krahila-summary-report.pdf")
      notify(
        "Filtered PDF report downloaded. CSV preserves names in all languages.",
      )
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to export PDF.")
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[170px_1fr]">
      <aside>
        <p className="label">REPORT CATEGORIES</p>
        {reports.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setReport(name)}
            aria-pressed={report === name}
            className={`mb-1 w-full rounded-md px-2 py-2 text-left text-[10px] ${
              report === name
                ? "border border-[#e2e2df] bg-white font-semibold"
                : ""
            }`}
          >
            {name}
          </button>
        ))}
        <hr className="my-4 border-[#e2e2df]" />
        <p className="label">EXPORT CURRENT REPORT</p>
        <button
          className="secondary mb-2 w-full"
          disabled={invalidRange || ordersLoading || !!ordersError || exporting}
          onClick={() => void exportPdf()}
        >
          {exporting ? "Generating PDF…" : "Download Summary PDF"}
        </button>
        <button
          className="secondary w-full"
          disabled={invalidRange || ordersLoading || !!ordersError}
          onClick={exportCsv}
        >
          Export Clean CSV
        </button>
      </aside>
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap gap-3 items-end">
          <Field label="From (UTC)">
            <input
              className="input"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </Field>
          <Field label="Through (UTC)">
            <input
              className="input"
              type="date"
              min={from}
              value={through}
              onChange={(event) => setThrough(event.target.value)}
            />
          </Field>
          <Field label="Dataset">
            <select
              className="input"
              value={dataset}
              onChange={(event) => setDataset(event.target.value as Dataset)}
            >
              {["Operational", "Sample", "All"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
          <button
            className="secondary mb-4"
            onClick={() => {
              setFrom("")
              setThrough("")
              setDataset("Operational")
            }}
          >
            Clear filters
          </button>
        </div>
        {invalidRange && (
          <p role="alert" className="text-red-700">
            The start date must be on or before the end date.
          </p>
        )}
        <Card>
          <h2 className="font-semibold mb-2">{report}</h2>
          {notes.map((note) => (
            <p key={note} className="mb-1 text-[10px] text-[#666]">
              {note}
            </p>
          ))}
        </Card>
        <div className="grid gap-3 sm:grid-cols-3">
          <Card>
            <p>Order value excluding voids</p>
            <b>{money(summary.value)}</b>
          </Card>
          <Card>
            <p>Units excluding voids</p>
            <b>{summary.units}</b>
          </Card>
          <Card>
            <p>Orders in range</p>
            <b>{filtered.length}</b>
          </Card>
        </div>
        {(report === "Sales & Rev Reports" ||
          report === "Collection Performance") && (
          <Card>
            <h3 className="font-semibold">
              Daily collection item value · last 30 days ending {endDay} (UTC)
            </h3>
            <div className="mt-2 flex flex-wrap gap-3">
              {series.map(([name], index) => (
                <span key={name} style={{ color: colors[index] }}>
                  {name}
                </span>
              ))}
            </div>
            <svg
              viewBox="0 0 620 180"
              className="mt-2 h-[180px] w-full"
              role="img"
              aria-label={`Daily collection values ${trend[0].day} through ${endDay}`}
            >
              <line x1="10" x2="605" y1="150" y2="150" stroke="#ddd" />
              {series.map(([name], index) => (
                <polyline
                  key={name}
                  fill="none"
                  stroke={colors[index]}
                  strokeWidth="2"
                  points={trend
                    .map(
                      (bucket, i) =>
                        `${10 + (i * 595) / 29},${150 - ((bucket.values[name] || 0) / maxTrend) * 125}`,
                    )
                    .join(" ")}
                />
              ))}
              <text x="10" y="175" fontSize="10">
                {trend[0].day}
              </text>
              <text x="605" y="175" textAnchor="end" fontSize="10">
                {endDay}
              </text>
            </svg>
            {!series.length && <p>No matching non-void order items.</p>}
          </Card>
        )}
        {report === "Size Demands Analytics" && (
          <Card>
            {sizes.map(([size, quantity]) => (
              <Bar
                key={size}
                label={`${size} · ${quantity} units`}
                value={summary.units ? (quantity / summary.units) * 100 : 0}
                color="#006b47"
              />
            ))}
            {!sizes.length && <p>No size data in range.</p>}
          </Card>
        )}
        {report === "Returns & Defect Analysis" && (
          <Card>
            <p>Cancellation rate</p>
            <b>
              {filtered.length
                ? ((voids / filtered.length) * 100).toFixed(1)
                : "0.0"}
              %
            </b>
            <p className="mt-2">
              Return and defect rates require separate return records.
            </p>
          </Card>
        )}
        <Card>
          <div className="overflow-auto">
            <table className="data-table">
              <thead>
                <tr>
                  {headers.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index}>
                    {row.map((cell, column) => (
                      <td key={column}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <p className="py-5">No records match this report and range.</p>
          )}
        </Card>
      </section>
    </div>
  )
}
