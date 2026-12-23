import { ReactNode } from "react"
import { ASSETS_BASE, formatMoney } from "../store"
import { Order } from "../types"

export function Card({
  children,
  className = "",
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={`card ${className}`}>{children}</div>
}

export function Field({
  label,
  children,
}: {
  label: ReactNode
  children: ReactNode
}) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-[10px] font-medium text-[#555552]">
        {label}
      </span>
      {children}
    </label>
  )
}

export function Toggle({
  value,
  onChange,
}: {
  value: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className={`relative h-[18px] w-[30px] rounded-full transition-colors ${
        value ? "bg-[#00704a]" : "bg-[#ddd]"
      }`}
      aria-pressed={value}
    >
      <span
        className={`absolute top-[2px] size-[14px] rounded-full bg-white transition-all ${
          value ? "left-[14px]" : "left-[2px]"
        }`}
      />
    </button>
  )
}

export function Pair({
  a,
  b,
  strong = false,
}: {
  a: string
  b: string
  strong?: boolean
}) {
  return (
    <div
      className={`flex justify-between gap-3 text-[10px] ${
        strong ? "font-bold" : ""
      }`}
    >
      <span className="text-[#666]">{a}</span>
      <span className="text-right">{b}</span>
    </div>
  )
}

export function Pill({ value }: { value: string }) {
  const bad = /Out|Unpaid|Refunded|Returned|Voided/.test(value)
  const warn = /Low|Pending|Gold|Cashier/.test(value)
  const blue = /Ship|Process|Admin|Manager|Platinum|Black/.test(value)
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-[9px] font-medium ${
        bad
          ? "bg-red-100 text-red-700"
          : warn
            ? "bg-amber-100 text-amber-700"
            : blue
              ? "bg-indigo-100 text-indigo-700"
              : "bg-emerald-100 text-emerald-700"
      }`}
    >
      {value}
    </span>
  )
}

export function Kpi({
  label,
  value,
  tag,
  chart,
  danger,
  bare,
}: {
  label: string
  value: string
  tag: string
  chart?: string
  danger?: boolean
  bare?: boolean
}) {
  const body = (
    <>
      <div className="flex justify-between text-[9px] text-[#555]">
        <span>{label}</span>
        <span
          className={`rounded px-1.5 py-0.5 text-[8px] ${
            danger ? "bg-red-100 text-red-700" : "bg-[#e8f4ec] text-[#006b47]"
          }`}
        >
          {tag}
        </span>
      </div>
      <div className="mt-3 flex items-end justify-between">
        <b className={`text-[22px] ${danger ? "text-red-600" : ""}`}>{value}</b>
        {chart && (
          <img src={`${ASSETS_BASE}/${chart}`} className="h-7 w-20" alt="" />
        )}
      </div>
    </>
  )
  return bare ? body : <Card>{body}</Card>
}

export function Bar({
  label,
  value,
  color,
}: {
  label: string
  value: number
  color: string
}) {
  return (
    <div className="mb-1.5 grid grid-cols-[74px_1fr_28px] items-center gap-2 text-[9px]">
      <span className="truncate">{label}</span>
      <div className="h-1.5 rounded bg-[#eee]">
        <div
          className="h-full rounded transition-all"
          style={{ width: `${Math.min(100, value)}%`, background: color }}
        />
      </div>
      <b>{value}%</b>
    </div>
  )
}

export function OrderTable({
  orders,
  currencySymbol = "₱",
  selectedOrderId,
  onSelect,
  scrollable = false,
}: {
  orders: Order[]
  currencySymbol?: string
  selectedOrderId?: string
  onSelect?: (order: Order) => void
  scrollable?: boolean
}) {
  return (
    <div
      role={scrollable ? "region" : undefined}
      aria-label={scrollable ? "Scrollable order registry" : undefined}
      tabIndex={scrollable ? 0 : undefined}
      className={`overflow-x-auto ${
        scrollable
          ? "min-h-0 max-h-[65dvh] flex-1 overflow-y-auto overscroll-contain xl:max-h-none"
          : ""
      }`}
    >
      <table className="data-table">
        <thead
          className={scrollable ? "sticky top-0 z-10 bg-[#f4f4f2]" : undefined}
        >
          <tr>
            <th>ORDER ID</th>
            <th>CUSTOMER</th>
            <th>ITEMS</th>
            <th>CHANNEL</th>
            <th>TOTAL</th>
            <th>STATUS</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const summary = order.items
              .map((it) => `${it.qty}× ${it.name} (${it.size})`)
              .join(", ")
            return (
              <tr
                key={order.id}
                onClick={(event) => {
                  if (!onSelect) return
                  event.currentTarget
                    .querySelector<HTMLButtonElement>("[data-order-select]")
                    ?.focus()
                  onSelect(order)
                }}
                className={`${onSelect ? "cursor-pointer" : ""} ${
                  selectedOrderId === order.id ? "bg-[#f2f6f4]" : ""
                }`}
              >
                <td>
                  {onSelect ? (
                    <button
                      type="button"
                      data-order-select
                      className="rounded text-left font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[#006b47]"
                      onClick={(event) => {
                        event.stopPropagation()
                        onSelect(order)
                      }}
                    >
                      {order.id}
                    </button>
                  ) : (
                    <b>{order.id}</b>
                  )}
                </td>
                <td>{order.customerName}</td>
                <td className="max-w-[220px] truncate">{summary}</td>
                <td>
                  <span className="rounded bg-[#f3f3f2] px-1.5 py-0.5 text-[8px] text-[#555]">
                    {order.channel}
                  </span>
                </td>
                <td>
                  <b>{formatMoney(order.total, currencySymbol)}</b>
                </td>
                <td>
                  <Pill value={order.status} />
                </td>
              </tr>
            )
          })}
          {orders.length === 0 && (
            <tr>
              <td colSpan={6} className="py-6 text-center text-[#888]">
                No matching orders found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
