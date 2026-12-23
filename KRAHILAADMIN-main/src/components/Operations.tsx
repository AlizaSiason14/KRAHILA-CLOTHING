import { FormEvent, useState } from "react"
import { usePurchaseHistory } from "../lib/usePurchaseHistory"
import { formatMoney, useStore } from "../store"
import { Supplier } from "../types"
import { Card, Field } from "./ui"

export function Transactions({ search }: { search: string }) {
  const { orders, importSampleTransactions, refreshOrders, ordersLoading, ordersSaving } = useStore()
  const [from, setFrom] = useState("2026-02-01")
  const [to, setTo] = useState("2026-09-30")
  const [source, setSource] = useState("All")
  const [selected, setSelected] = useState("")
  const rows = orders.filter(order => {
    const date = new Date(order.createdAt)
    if (!Number.isFinite(date.getTime())) return false
    const day = date.toLocaleDateString("en-CA")
    return (!from || day >= from) && (!to || day <= to) &&
      (source === "All" || (source === "Sample" ? order.sample : !order.sample)) &&
      `${order.id} ${order.customerName} ${order.paymentMethod}`.toLowerCase().includes(search.toLowerCase())
  }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const active = rows.find(order => order.id === selected)
  const total = rows.filter(order => order.status !== "Voided").reduce((sum, order) => sum + order.total, 0)

  function exportCsv() {
    const records = [["ID", "Date", "Customer", "Payment", "Channel", "Status", "Subtotal", "Tax", "Total", "Dataset"],
      ...rows.map(order => [order.id, order.createdAt, order.customerName, order.paymentMethod, order.channel, order.status, order.subtotal, order.tax, order.total, order.sample ? "Sample" : "Operational"])]
    const csv = records.map(row => row.map(value => {
      const text = String(value)
      const safe = /^[=+@\-\t\r]/.test(text) ? "'" + text : text
      return '"' + safe.replace(/"/g, '""') + '"'
    }).join(",")).join("\r\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = "krahila-transactions.csv"
    link.click()
    URL.revokeObjectURL(url)
  }

  return <div className="space-y-4">
    <Card><p>Transactions are loaded from Supabase. Sample records are labeled in this ledger and exports.</p></Card>
    <div className="flex flex-wrap gap-3 items-end">
      <Field label="From"><input className="input" type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field>
      <Field label="Through"><input className="input" type="date" min={from} value={to} onChange={e => setTo(e.target.value)} /></Field>
      <Field label="Dataset"><select className="input" value={source} onChange={e => setSource(e.target.value)}>{["All", "Sample", "Operational"].map(value => <option key={value}>{value}</option>)}</select></Field>
      <button className="secondary mb-4" onClick={exportCsv}>Export CSV</button>
      <button className="secondary mb-4" disabled={ordersLoading || ordersSaving} onClick={() => void refreshOrders()}>Refresh transactions</button>
      <button className="primary mb-4" disabled={ordersLoading || ordersSaving} onClick={() => void importSampleTransactions()}>Load sample transactions · Feb–Sep 2026</button>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <Card><p>Transactions</p><strong className="text-xl">{rows.length}</strong></Card>
      <Card><p>Total excluding voids</p><strong className="text-xl">{formatMoney(total)}</strong></Card>
      <Card><p>Sample transactions</p><strong className="text-xl">{rows.filter(order => order.sample).length}</strong></Card>
    </div>
    <Card><div className="overflow-auto"><table className="data-table">
      <thead><tr>{["Transaction", "Date", "Customer", "Payment", "Status", "Total", "Dataset"].map(title => <th key={title}>{title}</th>)}</tr></thead>
      <tbody>{rows.map(order => <tr key={order.id}><td><button className="underline" onClick={() => setSelected(order.id)}>{order.id}</button></td><td>{new Date(order.createdAt).toLocaleDateString()}</td><td>{order.customerName}</td><td>{order.paymentMethod}</td><td>{order.status}</td><td>{formatMoney(order.total)}</td><td>{order.sample ? "Sample" : "Operational"}</td></tr>)}</tbody>
    </table></div>{!rows.length && <p className="py-6">No transactions match these filters.</p>}</Card>
    {active && <Card><h2 className="font-bold mb-3">{active.id} · {active.sample ? "Sample transaction" : "Transaction"}</h2>{active.items.map((item, index) => <p key={index}>{item.name} · {item.size} · {item.color} · {item.qty} × {formatMoney(item.unitPrice)}</p>)}<p className="mt-3">Subtotal {formatMoney(active.subtotal)} · Tax {formatMoney(active.tax)} · Total {formatMoney(active.total)}</p></Card>}
  </div>
}

const emptySupplier: Supplier = { id: "", name: "", email: "", phone: "", address: "", active: true }

export function Suppliers({ search }: { search: string }) {
  const { suppliers, purchases, inventory, saveSupplier, addPurchase, receivePurchase } = useStore()
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [message, setMessage] = useState("")
  const { allPurchases, allSuppliers, remoteIds, historyLoading, historyError, refreshHistory } = usePurchaseHistory(purchases, suppliers)
  const historyRows = allPurchases.filter(purchase => {
    const variant = inventory.find(item => item.sku === purchase.sku)
    return `${purchase.id} ${allSuppliers.get(purchase.supplierId)?.name ?? ""} ${purchase.sku} ${variant?.productName ?? ""}`.toLowerCase().includes(search.toLowerCase())
  }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const visible = suppliers.filter(supplier => `${supplier.name} ${supplier.email}`.toLowerCase().includes(search.toLowerCase()))
  const received = allPurchases.filter(purchase => purchase.receivedAt)
  const spend = received.reduce((sum, purchase) => sum + purchase.quantity * purchase.unitCost, 0)

  function orderStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const quantity = Number(data.get("quantity"))
    const unitCost = Number(data.get("cost"))
    if (!Number.isInteger(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost < 0) {
      setMessage("Enter a positive whole quantity and a valid unit cost.")
      return
    }
    addPurchase({ id: crypto.randomUUID(), supplierId: String(data.get("supplier")), sku: String(data.get("sku")), quantity, unitCost, createdAt: new Date().toISOString() })
    setMessage("Purchase order created. Receive it when the goods arrive to update stock.")
    form.reset()
  }

  return <div className="space-y-4">
    <Card><p>Purchase history includes existing Supabase records and purchases saved in this browser. Supabase records are read-only here. Receiving a browser purchase increases local stock once.</p></Card>
    <div className="grid gap-3 sm:grid-cols-4">
      <Card><p>Browser-saved active suppliers</p><strong className="text-xl">{suppliers.filter(supplier => supplier.active).length}</strong></Card>
      <Card><p>Open purchases</p><strong className="text-xl">{allPurchases.length - received.length}</strong></Card>
      <Card><p>Received purchases</p><strong className="text-xl">{received.length}</strong></Card>
      <Card><p>Received value</p><strong className="text-xl">{formatMoney(spend)}</strong></Card>
    </div>
    <button className="primary" onClick={() => setEditing({ ...emptySupplier })}>Add supplier</button>
    {editing && <Card><form onSubmit={e => {
      e.preventDefault()
      saveSupplier({ ...editing, name: editing.name.trim(), id: editing.id || crypto.randomUUID() })
      setEditing(null)
    }} className="grid gap-3 sm:grid-cols-2">
      {(["name", "email", "phone", "address"] as const).map(key => <Field key={key} label={key}><input className="input" aria-label={`Supplier ${key}`} required={key === "name"} type={key === "email" ? "email" : "text"} value={editing[key]} onChange={e => setEditing({ ...editing, [key]: e.target.value })} /></Field>)}
      <button className="primary">Save supplier</button><button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button>
    </form></Card>}
    <Card><h2 className="font-bold mb-3">Supplier directory</h2><div className="overflow-auto"><table className="data-table"><thead><tr>{["Supplier", "Contact", "Address", "Status", "Actions"].map(title => <th key={title}>{title}</th>)}</tr></thead><tbody>{visible.map(supplier => <tr key={supplier.id}><td>{supplier.name}</td><td>{supplier.email}<br />{supplier.phone}</td><td>{supplier.address}</td><td>{supplier.active ? "Active" : "Inactive"}</td><td><button className="secondary" onClick={() => setEditing(supplier)}>Edit</button> <button className="secondary" onClick={() => saveSupplier({ ...supplier, active: !supplier.active })}>{supplier.active ? "Deactivate" : "Activate"}</button></td></tr>)}</tbody></table></div>{!visible.length && <p className="py-4">Add a supplier to start purchasing stock.</p>}</Card>
    <Card><h2 className="font-bold mb-3">New purchase order</h2><form onSubmit={orderStock} className="grid gap-3 sm:grid-cols-4">
      <Field label="Supplier"><select className="input" name="supplier" required><option value="">Choose supplier</option>{suppliers.filter(supplier => supplier.active).map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></Field>
      <Field label="Stock variant"><select className="input" name="sku" required><option value="">Choose variant</option>{[...new Map(inventory.map(item => [item.sku, item])).values()].map(item => <option key={item.sku} value={item.sku}>{item.productName} · {item.size} · {item.color}</option>)}</select></Field>
      <Field label="Quantity"><input className="input" name="quantity" type="number" min="1" step="1" required /></Field>
      <Field label="Unit cost"><input className="input" name="cost" type="number" min="0" step="0.01" required /></Field>
      <button className="primary">Create purchase order</button>
    </form><p role="status" className="mt-3">{message}</p></Card>
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold">Purchase history</h2>
        <button className="secondary" disabled={historyLoading} onClick={() => void refreshHistory()}>{historyLoading ? "Loading purchases…" : "Refresh purchase history"}</button>
      </div>
      <p className="mb-3 text-xs text-[#666]">Existing supplier purchases only, linked by supplier ID and inventory SKU. Customer sales are not supplier purchases.</p>
      {historyError && <p role="alert" className="mb-3 rounded border border-amber-300 bg-amber-50 p-3 text-xs">Supabase purchase history could not be verified: {historyError} Only browser-saved records are available below. Check your Supabase connection and authorized staff access, then refresh.</p>}
      <div className="overflow-auto"><table className="data-table">
        <thead><tr>{["Supplier", "SKU / Product", "Quantity", "Value", "Created", "Status", "Source"].map(title => <th key={title}>{title}</th>)}</tr></thead>
        <tbody>{historyRows.map(purchase => {
          const variant = inventory.find(item => item.sku === purchase.sku)
          const remote = remoteIds.has(purchase.id)
          return <tr key={purchase.id}>
            <td>{allSuppliers.get(purchase.supplierId)?.name || `Supplier ${purchase.supplierId}`}</td>
            <td><b>{purchase.sku}</b><p className="text-xs text-[#666]">{variant ? `${variant.productName} · ${variant.size} · ${variant.color}` : "No matching local inventory variant"}</p><p className="text-[10px] text-[#777]">PO {purchase.id}</p></td>
            <td>{purchase.quantity}</td>
            <td>{formatMoney(purchase.quantity * purchase.unitCost)}</td>
            <td>{new Date(purchase.createdAt).toLocaleDateString()}</td>
            <td>{purchase.receivedAt ? <>Received<p className="text-xs text-[#666]">{new Date(purchase.receivedAt).toLocaleDateString()}</p></> : remote ? "Awaiting receipt" : <button className="primary" onClick={() => receivePurchase(purchase.id)}>Receive stock</button>}</td>
            <td>{remote ? "Supabase" : "Saved in browser"}</td>
          </tr>
        })}</tbody>
      </table></div>
      {!historyRows.length && <p role="status" className="py-4">{historyLoading ? "Checking existing supplier purchases…" : search ? "No saved purchases match your search." : historyError ? "No browser-saved purchase orders. Supabase history is unavailable." : "No existing supplier purchases found for this account."}</p>}
    </Card>
  </div>
}
