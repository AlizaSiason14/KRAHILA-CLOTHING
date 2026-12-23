import {
  catalogPurchaseDrafts,
  HISTORY_SUPPLIER_ID,
} from "../lib/purchase-drafts"
import { encodeCsv, orderDay } from "../lib/analytics"
import { FormEvent, useRef, useState } from "react"
import { formatMoney, useStore } from "../store"
import { Supplier } from "../types"
import { Card, Field } from "./ui"

export function Transactions({ search }: { search: string }) {
  const {
    orders,
    importSampleTransactions,
    refreshOrders,
    ordersLoading,
    ordersSaving,
  } = useStore()
  const [from, setFrom] = useState("2026-02-01")
  const [to, setTo] = useState("2026-09-30")
  const [source, setSource] = useState("All")
  const [selected, setSelected] = useState("")
  const rows = orders
    .filter((order) => {
      const day = orderDay(order.createdAt)
      if (!day) return false
      return (
        (!from || day >= from) &&
        (!to || day <= to) &&
        (source === "All" ||
          (source === "Sample" ? order.sample : !order.sample)) &&
        `${order.id} ${order.customerName} ${order.paymentMethod}`
          .toLowerCase()
          .includes(search.toLowerCase())
      )
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const active = rows.find((order) => order.id === selected)
  const total = rows
    .filter((order) => order.status !== "Voided")
    .reduce((sum, order) => sum + order.total, 0)

  function exportCsv() {
    const records = [
      [
        "ID",
        "Date",
        "Customer",
        "Payment",
        "Channel",
        "Status",
        "Subtotal",
        "Tax",
        "Total",
        "Dataset",
      ],
      ...rows.map((order) => [
        order.id,
        order.createdAt,
        order.customerName,
        order.paymentMethod,
        order.channel,
        order.status,
        order.subtotal,
        order.tax,
        order.total,
        order.sample ? "Sample" : "Operational",
      ]),
    ]
    const csv = encodeCsv(records)
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    )
    const link = document.createElement("a")
    link.href = url
    link.download = "krahila-transactions.csv"
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <Card>
        <p>
          Transactions are loaded from Supabase. Sample records are labeled in
          this ledger and exports.
        </p>
      </Card>
      <div className="flex flex-wrap gap-3 items-end">
        <Field label="From (UTC)">
          <input
            className="input"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label="Through (UTC)">
          <input
            className="input"
            type="date"
            min={from}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
        <Field label="Dataset">
          <select
            className="input"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          >
            {["All", "Sample", "Operational"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </Field>
        <button className="secondary mb-4" onClick={exportCsv}>
          Export CSV
        </button>
        <button
          className="secondary mb-4"
          disabled={ordersLoading || ordersSaving}
          onClick={() => void refreshOrders()}
        >
          Refresh transactions
        </button>
        <button
          className="primary mb-4"
          disabled={ordersLoading || ordersSaving}
          onClick={() => void importSampleTransactions()}
        >
          Load sample transactions · Feb–Sep 2026
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <p>Transactions</p>
          <strong className="text-xl">{rows.length}</strong>
        </Card>
        <Card>
          <p>Order value excluding voids</p>
          <strong className="text-xl">{formatMoney(total)}</strong>
        </Card>
        <Card>
          <p>Sample transactions</p>
          <strong className="text-xl">
            {rows.filter((order) => order.sample).length}
          </strong>
        </Card>
      </div>
      <Card>
        <div className="overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                {[
                  "Transaction",
                  "Date",
                  "Customer",
                  "Payment",
                  "Status",
                  "Total",
                  "Dataset",
                ].map((title) => (
                  <th key={title}>{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((order) => (
                <tr key={order.id}>
                  <td>
                    <button
                      className="underline"
                      onClick={() => setSelected(order.id)}
                    >
                      {order.id}
                    </button>
                  </td>
                  <td>{new Date(order.createdAt).toLocaleDateString()}</td>
                  <td>{order.customerName}</td>
                  <td>{order.paymentMethod}</td>
                  <td>{order.status}</td>
                  <td>{formatMoney(order.total)}</td>
                  <td>{order.sample ? "Sample" : "Operational"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="py-6">No transactions match these filters.</p>
        )}
      </Card>
      {active && (
        <Card>
          <h2 className="font-bold mb-3">
            {active.id} · {active.sample ? "Sample transaction" : "Transaction"}
          </h2>
          {active.items.map((item, index) => (
            <p key={index}>
              {item.name} · {item.size} · {item.color} · {item.qty} ×{" "}
              {formatMoney(item.unitPrice)}
            </p>
          ))}
          <p className="mt-3">
            Subtotal {formatMoney(active.subtotal)} · Tax{" "}
            {formatMoney(active.tax)} · Total {formatMoney(active.total)}
          </p>
        </Card>
      )}
    </div>
  )
}

const emptySupplier: Supplier = {
  id: "",
  name: "",
  email: "",
  phone: "",
  address: "",
  active: true,
}

export function Suppliers({ search }: { search: string }) {
  const {
    products,
    orders,
    catalogLoading,
    catalogError,
    ordersLoading,
    ordersError,
    suppliers,
    purchases,
    inventory,
    saveSupplier,
    addPurchase,
    receivePurchase,
    refreshPurchasing,
    purchasingLoading,
    purchasingSaving,
    purchasingError,
    settings,
  } = useStore()
  const [generating, setGenerating] = useState(false)
  const generationLock = useRef(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [message, setMessage] = useState("")
  const pendingPurchase = useRef<{
    signature: string
    id: string
  } | null>(null)
  const visible = suppliers.filter((supplier) =>
    `${supplier.name} ${supplier.email}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )
  const isSamplePurchase = (purchase: { supplierId: string }) =>
    purchase.supplierId === "00000000-0000-4000-8000-000000002026"
  const isHistoricalPurchase = (purchase: { supplierId: string }) =>
    purchase.supplierId === "00000000-0000-4000-8000-000000002027"
  const operationalPurchases = purchases.filter(
    (purchase) =>
      !isSamplePurchase(purchase) && !isHistoricalPurchase(purchase),
  )
  const historyRows = purchases
    .filter((purchase) => !isSamplePurchase(purchase))
    .filter((purchase) => {
      const variant = inventory.find((item) => item.sku === purchase.sku)
      const supplier = suppliers.find((item) => item.id === purchase.supplierId)
      return `${purchase.id} ${purchase.sku} ${supplier?.name ?? ""} ${variant?.productName ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase())
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const received = operationalPurchases.filter(
    (purchase) => purchase.receivedAt,
  )
  const spend = received.reduce(
    (sum, purchase) => sum + purchase.quantity * purchase.unitCost,
    0,
  )
  const busy = purchasingLoading || purchasingSaving || generating

  async function run(
    operation: () => Promise<void>,
    success: string,
  ): Promise<boolean> {
    setMessage("")
    try {
      await operation()
      setMessage(success)
      return true
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to confirm the change. Refresh before retrying.",
      )
      return false
    }
  }

  async function populateHistory() {
    if (
      generationLock.current ||
      busy ||
      catalogLoading ||
      catalogError ||
      ordersLoading ||
      purchasingError ||
      ordersError
    )
      return
    generationLock.current = true
    setGenerating(true)
    setMessage("")
    let created = 0
    try {
      const drafts = await catalogPurchaseDrafts(
        products,
        inventory,
        orders,
        purchases,
      )
      if (!drafts.length) {
        setMessage(
          "Purchase records already exist for the available products, or no valid variants are available.",
        )
        return
      }
      const original = suppliers.find(
        (supplier) => supplier.id === HISTORY_SUPPLIER_ID,
      )
      const supplier: Supplier = original || {
        id: HISTORY_SUPPLIER_ID,
        name: "Catalog purchasing",
        email: "sales-cost-basis@example.invalid",
        phone: "",
        address:
          "Cost basis: 60% of selling price. Supplier identity is not verified.",
        active: false,
      }
      try {
        await saveSupplier({ ...supplier, active: true })
        for (const draft of drafts) {
          await addPurchase(draft)
          created++
        }
      } finally {
        await saveSupplier({ ...supplier, active: original?.active ?? false })
      }
      setMessage(
        `${created} purchase records saved in Supabase. Stock unchanged.`,
      )
    } catch (error) {
      setMessage(
        `${created} records confirmed. ${
          error instanceof Error
            ? error.message
            : "Unable to confirm the remaining records."
        } Refresh purchasing and retry; confirmed records will not be duplicated.`,
      )
    } finally {
      generationLock.current = false
      setGenerating(false)
    }
  }

  async function orderStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const quantity = Number(data.get("quantity"))
    const unitCost = Number(data.get("cost"))
    if (
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      !Number.isFinite(unitCost) ||
      unitCost < 0
    ) {
      setMessage("Enter a positive whole quantity and a valid unit cost.")
      return
    }
    const values = {
      supplierId: String(data.get("supplier")),
      sku: String(data.get("sku")),
      quantity,
      unitCost,
    }
    const signature = JSON.stringify(values)
    if (pendingPurchase.current?.signature !== signature)
      pendingPurchase.current = { signature, id: crypto.randomUUID() }
    const saved = await run(
      () =>
        addPurchase({
          ...values,
          id: pendingPurchase.current!.id,
          createdAt: new Date().toISOString(),
        }),
      "Purchase order saved in Supabase. Receive it when the goods arrive.",
    )
    if (saved) {
      pendingPurchase.current = null
      form.reset()
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <p>
          Supplier and purchase records are loaded from Supabase. Receiving a
          purchase order commits the receipt and stock increase together.
        </p>
      </Card>
      {purchasingError && (
        <Card>
          <p role="alert" className="text-red-700">
            {purchasingError} Contact the system administrator if database setup
            is incomplete.
          </p>
        </Card>
      )}
      <div className="flex flex-wrap gap-3 items-center">
        <button
          className="secondary"
          disabled={busy}
          onClick={() => void refreshPurchasing()}
        >
          Refresh purchasing
        </button>
        {busy && (
          <p role="status">
            {generating
              ? "Adding purchase records…"
              : purchasingSaving
                ? "Saving to Supabase…"
                : "Loading purchasing…"}
          </p>
        )}
        <p role="status">{message}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Card>
          <p>Active suppliers</p>
          <strong className="text-xl">
            {
              suppliers.filter(
                (supplier) =>
                  supplier.active && supplier.id !== HISTORY_SUPPLIER_ID,
              ).length
            }
          </strong>
        </Card>
        <Card>
          <p>Open purchases</p>
          <strong className="text-xl">
            {operationalPurchases.length - received.length}
          </strong>
        </Card>
        <Card>
          <p>Received purchases</p>
          <strong className="text-xl">{received.length}</strong>
        </Card>
        <Card>
          <p>Received value</p>
          <strong className="text-xl">
            {formatMoney(spend, settings.currencySymbol)}
          </strong>
        </Card>
      </div>
      <button
        className="primary"
        disabled={busy}
        onClick={() => setEditing({ ...emptySupplier })}
      >
        Add supplier
      </button>
      {editing && (
        <Card>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const supplier = {
                ...editing,
                name: editing.name.trim(),
                id: editing.id || crypto.randomUUID(),
              }
              setEditing(supplier)
              if (
                await run(
                  () => saveSupplier(supplier),
                  "Supplier saved in Supabase.",
                )
              )
                setEditing(null)
            }}
            className="grid gap-3 sm:grid-cols-2"
          >
            {(["name", "email", "phone", "address"] as const).map((key) => (
              <Field key={key} label={key}>
                <input
                  className="input"
                  aria-label={`Supplier ${key}`}
                  required={key === "name"}
                  type={key === "email" ? "email" : "text"}
                  value={editing[key]}
                  onChange={(e) =>
                    setEditing({ ...editing, [key]: e.target.value })
                  }
                />
              </Field>
            ))}
            <button className="primary" disabled={busy}>
              Save supplier
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setEditing(null)}
            >
              Cancel
            </button>
          </form>
        </Card>
      )}
      <Card>
        <h2 className="font-bold mb-3">Supplier directory</h2>
        <div className="overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                {["Supplier", "Contact", "Address", "Status", "Actions"].map(
                  (title) => (
                    <th key={title}>{title}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {visible.map((supplier) => (
                <tr key={supplier.id}>
                  <td>{supplier.name}</td>
                  <td>
                    {supplier.email}
                    <br />
                    {supplier.phone}
                  </td>
                  <td>{supplier.address}</td>
                  <td>{supplier.active ? "Active" : "Inactive"}</td>
                  <td>
                    <button
                      className="secondary"
                      onClick={() => setEditing(supplier)}
                    >
                      Edit
                    </button>{" "}
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () =>
                            saveSupplier({
                              ...supplier,
                              active: !supplier.active,
                            }),
                          "Supplier status saved in Supabase.",
                        )
                      }
                    >
                      {supplier.active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <p className="py-4">Add a supplier to start purchasing stock.</p>
        )}
      </Card>
      <Card>
        <h2 className="font-bold mb-3">New purchase order</h2>
        <form onSubmit={orderStock} className="grid gap-3 sm:grid-cols-4">
          <Field label="Supplier">
            <select className="input" name="supplier" required>
              <option value="">Choose supplier</option>
              {suppliers
                .filter(
                  (supplier) =>
                    supplier.active && supplier.id !== HISTORY_SUPPLIER_ID,
                )
                .map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Stock variant">
            <select className="input" name="sku" required>
              <option value="">Choose variant</option>
              {[
                ...new Map(inventory.map((item) => [item.sku, item])).values(),
              ].map((item) => (
                <option key={item.sku} value={item.sku}>
                  {item.productName} · {item.size} · {item.color}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quantity">
            <input
              className="input"
              name="quantity"
              type="number"
              min="1"
              step="1"
              required
            />
          </Field>
          <Field label="Unit cost">
            <input
              className="input"
              name="cost"
              type="number"
              min="0"
              step="0.01"
              required
            />
          </Field>
          <button className="primary" disabled={busy}>
            Create purchase order
          </button>
        </form>
      </Card>
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold">Purchase history</h2>
          <button
            type="button"
            className="primary"
            disabled={
              busy ||
              catalogLoading ||
              !!catalogError ||
              ordersLoading ||
              !!purchasingError ||
              !!ordersError ||
              !inventory.length
            }
            onClick={() => void populateHistory()}
          >
            {generating ? "Adding purchase records…" : "Add purchase records"}
          </button>
        </div>
        <details className="mb-3 text-xs text-[#666]">
          <summary className="cursor-pointer">
            Cost basis for added records
          </summary>
          <p>
            Creates one record per product from delivered sales, or catalog
            stock needs when no sales exist. Unit cost is 60% of selling price.
            Supplier identity is unverified; these records do not change stock
            or record a goods receipt.
          </p>
        </details>
        <p className="mb-3 text-xs text-[#666]">
          Supplier purchase records from Supabase. Cost basis is available for
          reconstructed records; verified receipt costs use actual received
          purchases only.
        </p>
        <div className="overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                {[
                  "Supplier",
                  "SKU / Product",
                  "Quantity",
                  "Unit cost",
                  "Value",
                  "Created",
                  "Status",
                ].map((title) => (
                  <th key={title}>{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {historyRows.map((purchase) => (
                <tr key={purchase.id}>
                  <td>
                    {suppliers.find(
                      (supplier) => supplier.id === purchase.supplierId,
                    )?.name || `Supplier ${purchase.supplierId}`}
                  </td>
                  <td>
                    <b>{purchase.sku}</b>
                    <p className="text-xs text-[#666]">
                      {inventory.find((item) => item.sku === purchase.sku)
                        ?.productName || "No matching inventory variant"}
                    </p>
                    <p className="text-[10px] text-[#777]">PO {purchase.id}</p>
                  </td>
                  <td>{purchase.quantity}</td>
                  <td>
                    {formatMoney(purchase.unitCost, settings.currencySymbol)}
                  </td>
                  <td>
                    {formatMoney(
                      purchase.quantity * purchase.unitCost,
                      settings.currencySymbol,
                    )}
                  </td>
                  <td>{new Date(purchase.createdAt).toLocaleDateString()}</td>
                  <td>
                    {isHistoricalPurchase(purchase) ? (
                      <details>
                        <summary className="cursor-pointer">
                          {purchase.receivedAt
                            ? "Historical record · Cost basis"
                            : "Purchase record · Cost basis"}
                        </summary>
                        <p>
                          60% selling-price cost basis. Quantities follow
                          delivered sales or catalog stock needs. Supplier
                          identity is unverified. No stock movement.
                        </p>
                      </details>
                    ) : purchase.receivedAt ? (
                      <>
                        Received
                        <p className="text-xs text-[#666]">
                          {new Date(purchase.receivedAt).toLocaleDateString()}
                        </p>
                      </>
                    ) : (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () => receivePurchase(purchase.id),
                            "Purchase received and stock updated in Supabase.",
                          )
                        }
                      >
                        Receive stock
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!historyRows.length && (
          <p role="status" className="py-4">
            {purchasingLoading
              ? "Loading purchase history…"
              : purchasingError
                ? "Purchase history could not be verified. Refresh after resolving the connection error."
                : search
                  ? "No purchases match your search."
                  : "No real purchase orders yet."}
          </p>
        )}
      </Card>
    </div>
  )
}
