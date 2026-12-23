import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

type OrderRow = {
  id: string
  created_at: string
  status: string
  total: number
  payment_method: string
  items: { productId: string; qty: number; sku?: string; size?: string; color?: string; name?: string }[]
}

export function orderView(row: OrderRow) {
  return {
    id: row.id,
    placed: new Date(row.created_at).toLocaleDateString('en-PH'),
    status: row.status,
    total: Number(row.total),
    items: row.items.map(item => ({ productId: /^\d+$/.test(item.productId) ? Number(item.productId) : item.productId, quantity: item.qty, sku: item.sku || '', size: item.size || 'Not recorded', color: item.color || 'Not recorded', name: item.name || 'Purchased item' })),
    arrival: row.status === 'Delivered' ? 'Delivered' : 'Delivery updates will appear here.',
    paymentMethod: row.payment_method,
  }
}

export async function customerOrders(supabase: SupabaseClient, userId: string) {
  const orders = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('orders').select('*')
      .eq('customer_id', userId)
      .order('created_at', { ascending: false }).order('id')
      .range(offset, offset + 499)
    if (error) throw new Error('Unable to load orders from Supabase. Please retry.')
    orders.push(...(data ?? []).map(orderView))
    if (!data || data.length < 500) return orders
  }
}
