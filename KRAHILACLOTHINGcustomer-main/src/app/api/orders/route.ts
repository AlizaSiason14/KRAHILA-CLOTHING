import { customerOrders, orderView } from '@/lib/customer-orders'
import { getOrderSession } from '@/lib/app-auth'
import { loadProducts } from '@/lib/catalog-server'

const paymentMethods = ['GCash', 'Credit / debit card', 'Cash on delivery']

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET() {
  try {
    const session = await getOrderSession()
    if (!session) return reply({ error: 'Sign in to view your orders.' }, 401)
    const orders = await customerOrders(session.supabase, session.user.email!)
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
    const products = await loadProducts()
    if (!paymentMethods.includes(input.payment) || !Array.isArray(input.items) || !input.items.length || input.items.length > products.length) {
      return reply({ error: 'Choose a payment method and at least one product.' }, 400)
    }

    const seen = new Set<string>()
    const items = []
    for (const item of input.items) {
      const product = products.find(product => String(product.id) === String(item?.productId))
      if (!product || seen.has(String(product.id)) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
        return reply({ error: 'Each product must have a quantity between 1 and 100.' }, 400)
      }
      seen.add(String(product.id))
      items.push({
        productId: String(product.id), sku: `WEB-${product.id}`, name: product.name,
        size: 'Standard', color: product.colors.split(' · ')[0], qty: item.quantity,
        unitPrice: product.price, image: product.image,
      })
    }
    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0)
    const row = {
      id: `WEB-${session.user.id}-${input.requestId}`,
      customer_email: session.user.email,
      customer_name: `${input.firstName.trim()} ${input.lastName.trim()}`,
      phone: input.phone.trim(),
      shipping_address: [input.street, input.city, input.postalCode].map(value => value.trim()).join(', '),
      items, subtotal, tax: 0, total: subtotal + (subtotal >= 2500 ? 0 : 180),
      payment_method: `Demo · ${input.payment}`, channel: 'Online', status: 'Pending',
      created_at: new Date().toISOString(),
    }
    // The primary key makes retries safe, including simultaneous requests.
    const saved = await session.supabase.from('orders').insert(row).select('*').single()
    if (!saved.error && saved.data) return reply({ order: orderView(saved.data) }, 201)
    if (saved.error?.code === '23505') {
      const existing = await session.supabase.from('orders').select('*')
        .eq('id', row.id).eq('customer_email', session.user.email).single()
      const stored = existing.data
      if (!existing.error && stored &&
          Array.isArray(stored.items) && stored.items.length === row.items.length &&
          stored.items.every((item: { productId: string; qty: number; unitPrice: number }, index: number) =>
            item.productId === row.items[index].productId && item.qty === row.items[index].qty &&
            item.unitPrice === row.items[index].unitPrice) &&
          stored.shipping_address === row.shipping_address &&
          stored.phone === row.phone && stored.customer_name === row.customer_name &&
          [row.payment_method, input.payment].includes(stored.payment_method) && Number(stored.total) === row.total) {
        return reply({ order: orderView(stored) })
      }
      return reply({ error: 'This order reference already exists with different details. Check your orders before retrying.' }, 409)
    }
    return reply({ error: 'Supabase could not confirm the order. Your bag is retained. Retry with the same checkout reference.' }, 502)
  } catch {
    return reply({ error: 'The order service is unavailable. Your bag is retained.' }, 503)
  }
}
