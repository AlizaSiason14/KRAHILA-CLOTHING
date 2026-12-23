import { customerOrders } from '@/lib/customer-orders'
import { getOrderSession } from '@/lib/app-auth'
import { appAuth } from '@/lib/app-auth'
import AccountClient from './AccountClient'

export default async function AccountPage() {
  const user = await appAuth.currentUser()
  const avatar = user && typeof user.avatar === 'object' ? user.avatar : null

  const session = await getOrderSession()
  let orders: Awaited<ReturnType<typeof customerOrders>> = []
  let orderError = ''
  if (session) {
    try {
      orders = await customerOrders(session.supabase, session.user.id)
    } catch {
      orderError = 'Unable to load your orders from Supabase. Please refresh to retry.'
    }
  }

  return (
    <>
    <AccountClient
      user={user ? {
        avatarUrl: avatar?.url ?? null,
        email: user.email,
        fullName: user.fullName,
      } : null}
    />
    {session && <section className="section">
      <h2 className="mb-4 text-2xl font-semibold">Your orders</h2>
      {orderError && <p role="alert">{orderError}</p>}
      {!orderError && !orders.length && <p>No orders yet.</p>}
      <div className="grid gap-4">
        {orders.map(order => <article key={order.id} className="rounded-xl border border-[#cbd2ce] p-5">
          <h3 className="font-semibold">{order.id}</h3>
          <p>Placed {order.placed} · {order.status}</p>
          <p>₱{order.total.toLocaleString('en-PH')} · {order.paymentMethod}</p>
          {order.items.map((item, index) => <p key={`${item.sku}-${index}`}>{item.quantity} × {item.name} · {item.size} · {item.color} · {item.sku}</p>)}
          <p>{order.items.reduce((sum, item) => sum + item.quantity, 0)} pieces</p>
        </article>)}
      </div>
    </section>}
    </>
  )
}
