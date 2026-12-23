import { supabase } from "./supabase"
import { PurchaseOrder, Supplier } from "../types"

// Read existing records only. Sales and opening stock are not evidence of a purchase.
export async function fetchPurchaseHistory(): Promise<{
  purchases: PurchaseOrder[]
  suppliers: Supplier[]
}> {
  async function readTable(table: "purchase_orders" | "suppliers") {
    const rows = []
    const signal = AbortSignal.timeout(15000)
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .order("id")
        .range(offset, offset + 499)
        .abortSignal(signal)
      if (error) throw new Error(error.message)
      rows.push(...(data ?? []))
      if (!data || data.length < 500) return rows
    }
  }

  const [purchases, suppliers] = await Promise.all([
    readTable("purchase_orders"),
    readTable("suppliers"),
  ])
  return {
    purchases: purchases.map((row) => ({
      id: row.id,
      supplierId: row.supplier_id,
      sku: row.sku,
      quantity: Number(row.quantity),
      unitCost: Number(row.unit_cost),
      createdAt: row.created_at,
      receivedAt: row.received_at ?? undefined,
    })),
    suppliers: suppliers.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email ?? "",
      phone: row.phone ?? "",
      address: row.address ?? "",
      active: row.active,
    })),
  }
}
