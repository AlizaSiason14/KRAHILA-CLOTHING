'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { trackingProgress } from '@/lib/order-tracking'

type TrackingOrder = {
  id: string
  placed: string
  status: string
  total: number
  items: { quantity: number; name?: string; size?: string; color?: string; sku?: string }[]
}

export function OrderTracking({ orders, loading, error, checkedAt, onRefresh }: {
  orders: TrackingOrder[]
  loading: boolean
  error: string
  checkedAt: string
  onRefresh: () => void
}) {
  const [query, setQuery] = useState('')
  const [searched, setSearched] = useState('')
  const selected = searched ? orders.find(order => order.id.toLowerCase() === searched.toLowerCase()) : orders[0]
  const progress = selected ? trackingProgress(selected.status) : null
  function track(event: FormEvent) {
    event.preventDefault()
    setSearched(query.trim())
    onRefresh()
  }
  return <section className="tracking section">
    <div className="tracking-copy">
      <span className="eyebrow">Your order updates</span>
      <h1>Track your order</h1>
      <p>View the latest status saved by the store. Sign in to the account used to place your order.</p>
      <form onSubmit={track}>
        <label className="sr-only" htmlFor="tracking-reference">Order number</label>
        <input id="tracking-reference" value={query} onChange={event => setQuery(event.target.value)} placeholder="Paste your complete order number" required autoComplete="off" />
        <button className="button primary" disabled={loading}>{loading ? 'Checking…' : 'Track order'}</button>
      </form>
      <Link className="text-link" href="/account">Open your account and order history →</Link>
    </div>
    <div className="tracking-card" aria-busy={loading}>
      {error && <p role="alert">{error}</p>}
      {selected && progress ? <>
        <div className="tracking-card-heading"><h2>{selected.id}</h2><button className="text-link" type="button" disabled={loading} onClick={onRefresh}>Refresh status</button></div>
        <p className={`order-status ${selected.status.toLowerCase()}`}>{selected.status}</p>
        <p className="tracking-status-copy">{progress.description}</p>
        <p>Placed {selected.placed} · Total ₱{selected.total.toLocaleString('en-PH')}</p>
        {!error && checkedAt && <p className="tracking-last-checked">Last checked {checkedAt}. Checks automatically every 15 seconds while this page is open.</p>}
        {error && <p className="tracking-last-checked">Showing the last loaded status. Refresh to check for updates.</p>}
        {progress.stages.length > 0 && <ol aria-label="Order progress">{progress.stages.map(stage => <li key={stage.label} className={stage.state} aria-current={stage.state === 'active' ? 'step' : undefined}><b>{stage.label}</b><span>{stage.state === 'active' ? 'Current status' : stage.state === 'done' ? 'Complete' : 'Upcoming'}</span></li>)}</ol>}
        <h3 className="tracking-items-heading">Items in this order</h3>
        {selected.items.map((item, index) => <p key={`${item.sku || 'item'}-${index}`} className="tracking-order-item">{item.quantity} × {item.name || 'Purchased item'}{item.size ? ` · ${item.size}` : ''}{item.color ? ` · ${item.color}` : ''}</p>)}
        <p className="tracking-last-checked">This shows store fulfillment status. Carrier tracking details are not available here.</p>
      </> : <p role="status">{loading ? 'Loading your order status…' : error ? 'Your order status could not be checked. Retry or open your account.' : searched ? 'No matching order in this account. Check the complete order number and the account you used at checkout.' : 'No orders found in this account yet.'}</p>}
    </div>
  </section>
}
