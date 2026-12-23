import { supabase } from "./supabase"
import { Order } from "../types"

export function orderToRow(order: Order) {
  return {
    id: order.id,
    customer_name: order.customerName,
    customer_email: order.customerEmail,
    shipping_address: order.shippingAddress,
    phone: order.phone,
    items: order.items,
    subtotal: order.subtotal,
    tax: order.tax,
    total: order.total,
    payment_method: order.paymentMethod,
    status: order.status,
    channel: order.channel,
    created_at: order.createdAt,
  }
}

export async function fetchOrders(): Promise<Order[]> {
  const orders: Order[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from("orders").select("*")
      .order("created_at", { ascending: false }).order("id")
      .range(offset, offset + pageSize - 1)
    if (error) throw new Error(error.message)
    for (const row of data ?? []) {
      if (!Array.isArray(row.items)) throw new Error(`Invalid order items for ${row.id}.`)
      orders.push(orderFromRow(row))
    }
    if (!data || data.length < pageSize) return orders
  }
}

export function orderFromRow(row: Record<string, any>): Order {
  if (!Array.isArray(row.items)) throw new Error("Supabase returned invalid order items.")
  return {
        id: row.id,
        sample: String(row.id).startsWith("SAMPLE-"),
        customerName: row.customer_name,
        customerEmail: row.customer_email ?? "",
        shippingAddress: row.shipping_address ?? "",
        phone: row.phone ?? "",
        items: row.items,
        subtotal: Number(row.subtotal),
        tax: Number(row.tax),
        total: Number(row.total),
        paymentMethod: row.payment_method,
        status: row.status,
        channel: row.channel,
        createdAt: row.created_at,
  }
}
