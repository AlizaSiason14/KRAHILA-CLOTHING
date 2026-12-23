import { mutateCatalog } from "./product-sync"
import { supabase } from "./supabase"
import type { PurchaseOrder, Supplier } from "../types"

function confirmed(
  error: {
    message: string
    code?: string
  } | null,
) {
  if (error)
    throw new Error(`Supabase could not confirm the change. ${error.message}`)
}

function purchaseFromRow(row: Record<string, any>): PurchaseOrder {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    sku: row.sku,
    quantity: Number(row.quantity),
    unitCost: Number(row.unit_cost),
    createdAt: row.created_at,
    receivedAt: row.received_at || undefined,
  }
}

async function allRows(table: string, order: string) {
  const rows: Record<string, any>[] = []
  const signal = AbortSignal.timeout(15000)
  for (let offset = 0; ; offset += 500) {
    const result = await supabase
      .from(table)
      .select("*")
      .order(order)
      .range(offset, offset + 499)
      .abortSignal(signal)
    if (result.error)
      throw new Error(
        `Unable to load Supabase ${table}. ${result.error.message}`,
      )
    rows.push(...(result.data || []))
    if (!result.data || result.data.length < 500) return rows
  }
}

export async function loadPurchasing() {
  const [suppliers, purchases] = await Promise.all([
    allRows("suppliers", "id"),
    allRows("purchase_orders", "id"),
  ])
  return {
    suppliers: suppliers.map(
      (row) =>
        ({
          id: row.id,
          name: row.name,
          email: row.email || "",
          phone: row.phone || "",
          address: row.address || "",
          active: row.active,
        }) satisfies Supplier,
    ),
    purchases: purchases
      .map(purchaseFromRow)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }
}

export async function saveSharedSupplier(
  supplier: Supplier,
): Promise<Supplier> {
  const name = supplier.name.trim()
  if (!name || name.length > 200)
    throw new Error("Enter a supplier name of up to 200 characters.")
  const value = {
    ...supplier,
    name,
    email: supplier.email.trim(),
    phone: supplier.phone.trim(),
    address: supplier.address.trim(),
  }
  const { data, error } = await supabase
    .from("suppliers")
    .upsert(value)
    .select("id")
    .single()
  confirmed(error)
  if (!data) throw new Error("Supabase did not confirm the supplier save.")
  return value
}

export async function createSharedPurchase(
  purchase: PurchaseOrder,
): Promise<PurchaseOrder> {
  if (
    !Number.isSafeInteger(purchase.quantity) ||
    purchase.quantity <= 0 ||
    !Number.isFinite(purchase.unitCost) ||
    purchase.unitCost < 0
  )
    throw new Error("Enter a positive whole quantity and a valid unit cost.")
  const { data, error } = await supabase.rpc("create_purchase_order", {
    purchase_id: purchase.id,
    supplier_id: purchase.supplierId,
    variant_sku: purchase.sku,
    quantity: purchase.quantity,
    unit_cost: purchase.unitCost,
  })
  confirmed(error)
  const saved = Array.isArray(data)
    ? data.length === 1
      ? data[0]
      : null
    : data
  if (!saved || saved.id !== purchase.id)
    throw new Error("Supabase did not return the purchase order.")
  return purchaseFromRow(saved)
}

export async function receiveSharedPurchase(
  id: string,
): Promise<PurchaseOrder> {
  const { data, error } = await mutateCatalog(() =>
    supabase.rpc("receive_purchase", { purchase_id: id }),
  )
  confirmed(error)
  const saved = Array.isArray(data)
    ? data.length === 1
      ? data[0]
      : null
    : data
  if (!saved?.received_at || saved.id !== id)
    throw new Error(
      "Supabase did not confirm the stock receipt. Refresh before retrying.",
    )
  return purchaseFromRow(saved)
}

export async function saveSharedCategory(name: string): Promise<string> {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > 60)
    throw new Error("Enter a category of up to 60 characters.")
  const { data, error } = await supabase.rpc("save_catalog_category", {
    category_name: trimmed,
  })
  confirmed(error)
  if (typeof data !== "string")
    throw new Error("Supabase did not confirm the category save.")
  return data
}

export async function adjustSharedStock(
  sku: string,
  quantity: number,
  adjustmentId: string,
): Promise<void> {
  if (!Number.isSafeInteger(quantity) || quantity <= 0)
    throw new Error("Enter a positive whole quantity.")
  const { error } = await mutateCatalog(() =>
    supabase.rpc("add_inventory_stock", {
      variant_sku: sku,
      quantity,
      adjustment_id: adjustmentId,
    }),
  )
  confirmed(error)
}
