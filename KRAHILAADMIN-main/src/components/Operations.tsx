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
  } = useStore()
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
  const received = purchases.filter((purchase) => purchase.receivedAt)
  const spend = received.reduce(
    (sum, purchase) => sum + purchase.quantity * purchase.unitCost,
    0,
  )
  const busy = purchasingLoading || purchasingSaving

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
            {purchasingSaving ? "Saving to Supabase…" : "Loading purchasing…"}
          </p>
        )}
        <p role="status">{message}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Card>
          <p>Active suppliers</p>
          <strong className="text-xl">
            {suppliers.filter((supplier) => supplier.active).length}
          </strong>
        </Card>
        <Card>
          <p>Open purchases</p>
          <strong className="text-xl">
            {purchases.length - received.length}
          </strong>
        </Card>
        <Card>
          <p>Received purchases</p>
          <strong className="text-xl">{received.length}</strong>
        </Card>
        <Card>
          <p>Received value</p>
          <strong className="text-xl">{formatMoney(spend)}</strong>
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
                .filter((supplier) => supplier.active)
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
        <h2 className="font-bold mb-3">Purchase history</h2>
        <div className="overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                {[
                  "Supplier",
                  "SKU",
                  "Quantity",
                  "Value",
                  "Created",
                  "Status",
                ].map((title) => (
                  <th key={title}>{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {purchases.map((purchase) => (
                <tr key={purchase.id}>
                  <td>
                    {
                      suppliers.find(
                        (supplier) => supplier.id === purchase.supplierId,
                      )?.name
                    }
                  </td>
                  <td>{purchase.sku}</td>
                  <td>{purchase.quantity}</td>
                  <td>{formatMoney(purchase.quantity * purchase.unitCost)}</td>
                  <td>{new Date(purchase.createdAt).toLocaleDateString()}</td>
                  <td>
                    {purchase.receivedAt ? (
                      "Received"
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
        {!purchases.length && <p className="py-4">No purchase orders yet.</p>}
      </Card>
    </div>
  )
}
