import { customerOrders, orderView } from '@/lib/customer-orders'
import { getOrderSession } from '@/lib/app-auth'

const paymentMethods = ['GCash', 'Credit / debit card', 'Cash on delivery']

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET() {
  try {
    const session = await getOrderSession()
    if (!session) return reply({ error: 'Sign in to view your orders.' }, 401)
    const orders = await customerOrders(session.supabase, session.user.id)
    return reply({ orders })
  } catch {
    return reply({ error: 'The order service is unavailable. Please retry.' }, 503)
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const url = new URL(request.url)
  const host = request.headers.get('host')
  const allowedOrigins = [url.origin, host ? `${url.protocol}//${host}` : null, process.env.FIGMA_PUBLIC_URL].filter(Boolean)
  if (origin && !allowedOrigins.includes(origin)) return reply({ error: 'Invalid request origin.' }, 403)

  try {
    const session = await getOrderSession()
    if (!session) return reply({ error: 'Sign in before placing an order.' }, 401)
    const text = await request.text()
    if (text.length > 20000) return reply({ error: 'The order is too large.' }, 413)
    let input
    try {
      input = JSON.parse(text)
    } catch {
      return reply({ error: 'Invalid order data.' }, 400)
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return reply({ error: 'Invalid order data.' }, 400)
    if (typeof input.requestId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.requestId)) {
      return reply({ error: 'Invalid order reference. Reload checkout and retry.' }, 400)
    }
    const limits = { firstName: 80, lastName: 80, phone: 40, street: 200, city: 80, postalCode: 20 } as const
    for (const [field, limit] of Object.entries(limits)) {
      if (typeof input[field] !== 'string' || !input[field].trim() || input[field].length > limit) {
        return reply({ error: `Enter a valid ${field}.` }, 400)
      }
    }
    if (!paymentMethods.includes(input.payment) || !Array.isArray(input.items) || !input.items.length || input.items.length > 100) {
      return reply({ error: 'Choose a payment method and between 1 and 100 variants.' }, 400)
    }
    const seen = new Set<string>()
    const items = []
    for (const item of input.items) {
      if (!item || !['string', 'number'].includes(typeof item.productId) ||
          typeof item.size !== 'string' || !item.size || item.size.length > 100 ||
          typeof item.color !== 'string' || !item.color || item.color.length > 100 ||
          !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
        return reply({ error: 'Choose a valid size, color and quantity for every piece.' }, 400)
      }
      const key = JSON.stringify([String(item.productId), item.size, item.color])
      if (seen.has(key)) return reply({ error: 'Combine repeated variants before checkout.' }, 400)
      seen.add(key)
      items.push({ productId: String(item.productId), size: item.size, color: item.color, qty: item.quantity })
    }
    // Pricing, exact SKU allocation, ownership, stock and idempotency share one database transaction.
    const saved = await session.supabase.rpc('create_sales_order', {
      request_id: input.requestId,
      requested_items: items,
      details: {
        customerName: `${input.firstName.trim()} ${input.lastName.trim()}`,
        phone: input.phone.trim(),
        shippingAddress: [input.street, input.city, input.postalCode].map(value => value.trim()).join(', '),
        paymentMethod: `Demo · ${input.payment}`, channel: 'Online',
      },
    })
    if (saved.error) {
      const status = saved.error.code === '42501' ? 403 : saved.error.code === '22023' ? 400 : ['23505', 'P0001'].includes(saved.error.code) ? 409 : 502
      return reply({ error: status === 502 ? 'Supabase could not confirm the order. Your bag is retained; retry with the same reference.' : saved.error.message }, status)
    }
    const order = Array.isArray(saved.data) ? saved.data[0] : saved.data
    if (!order?.id) return reply({ error: 'Supabase did not confirm the order. Your bag is retained.' }, 502)
    return reply({ order: orderView(order) }, 201)
  } catch {
    return reply({ error: 'The order service is unavailable. Your bag is retained.' }, 503)
  }
}
