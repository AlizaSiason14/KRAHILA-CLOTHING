import { salesCostBasis } from "../lib/cost-basis"
import { FormEvent, useState } from "react"
import { formatMoney, getImageUrl, getStockStatus, useStore } from "../store"
import { InventoryItem, Product } from "../types"
import { Card, Field, Pill } from "./ui"
import { ProductEditor } from "./ProductEditor"

export function InventoryCards({
  rows,
  notify,
}: {
  rows: InventoryItem[]
  notify: (message: string) => void
}) {
  const {
    products,
    inventory,
    orders,
    purchases,
    settings,
    categories,
    locations,
    updateProduct,
    ordersLoading,
    ordersError,
    purchasingLoading: historyLoading,
    purchasingError: historyError,
    refreshPurchasing,
  } = useStore()
  const [editing, setEditing] = useState<{
    id: string
    mode: "stock" | "product"
  } | null>(null)
  const groups = [...new Set(rows.map((row) => row.productId))].map((id) => ({
    id,
    product: products.find((product) => product.id === id),
    variants: rows.filter((row) => row.productId === id),
  }))

  return (
    <div className="space-y-3">
      <p className="text-xs text-[#777]">
        Stock and minimums total the matching variants. Cost is the average unit
        cost of recorded receipts for those SKUs. Sold counts exclude sample and
        voided orders and cover all locations.
      </p>
      {historyError && (
        <p role="status" className="text-xs text-amber-800">
          Receipt costs could not be verified: {historyError}
          <button
            className="secondary ml-2"
            disabled={historyLoading}
            onClick={() => void refreshPurchasing()}
          >
            Retry purchasing
          </button>
        </p>
      )}
      {ordersError && (
        <p role="alert" className="text-xs text-amber-800">
          Sales could not be loaded. Sold counts are unavailable.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map(({ id, product, variants }) => {
          const qty = variants.reduce((sum, row) => sum + row.qty, 0)
          const minimum = variants.reduce(
            (sum, row) => sum + row.reorderLevel,
            0,
          )
          const status = getStockStatus(qty, minimum)
          const skus = new Set(variants.map((row) => row.sku))
          const receipts = purchases.filter(
            (purchase) =>
              purchase.receivedAt &&
              skus.has(purchase.sku) &&
              purchase.supplierId !== "00000000-0000-4000-8000-000000002026" &&
              purchase.supplierId !== "00000000-0000-4000-8000-000000002027",
          )
          const receivedQty = receipts.reduce(
            (sum, purchase) => sum + purchase.quantity,
            0,
          )
          const cost = receivedQty
            ? receipts.reduce(
                (sum, purchase) => sum + purchase.quantity * purchase.unitCost,
                0,
              ) / receivedQty
            : null
          const soldItems = orders
            .filter((order) => !order.sample && order.status !== "Voided")
            .flatMap((order) => order.items)
            .filter((item) => item.productId === id)
          const sold = soldItems.reduce((sum, item) => sum + item.qty, 0)
          const historicalCosts = purchases.filter(
            (p) =>
              p.supplierId === "00000000-0000-4000-8000-000000002027" &&
              skus.has(p.sku) &&
              p.quantity > 0,
          )
          const historicalUnits = historicalCosts.reduce(
            (sum, p) => sum + p.quantity,
            0,
          )
          const calculatedCost = historicalUnits
            ? historicalCosts.reduce(
                (sum, p) => sum + p.quantity * p.unitCost,
                0,
              ) / historicalUnits
            : salesCostBasis(soldItems, product?.price)
          const displayCost = cost ?? calculatedCost
          const costLoading = historyLoading || (cost === null && ordersLoading)
          const costError = historyError || (cost === null && ordersError)
          const open = editing?.id === id
          return (
            <Card key={id}>
              <div className="flex flex-wrap items-start gap-3">
                <img
                  src={getImageUrl(product?.image || variants[0].image)}
                  alt={product?.name || variants[0].productName}
                  className="size-12 rounded-lg bg-[#f5f5f3] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold">
                    {product?.name || variants[0].productName}
                  </h2>
                  <p className="mt-1 text-[10px] text-[#777]">
                    {product?.skuPrefix || variants[0].sku} ·{" "}
                    {product?.category || "Uncategorized"}
                  </p>
                </div>
                <Pill value={status} />
                {product && (
                  <div className="flex w-full gap-2 sm:w-auto">
                    <button
                      className="secondary"
                      onClick={() =>
                        setEditing(
                          open && editing.mode === "stock"
                            ? null
                            : { id, mode: "stock" },
                        )
                      }
                      aria-expanded={open && editing.mode === "stock"}
                      aria-label={`Adjust stock for ${product.name}`}
                    >
                      Adjust
                    </button>
                    <button
                      className="secondary"
                      onClick={() =>
                        setEditing(
                          open && editing.mode === "product"
                            ? null
                            : { id, mode: "product" },
                        )
                      }
                      aria-expanded={open && editing.mode === "product"}
                      aria-label={`Edit ${product.name}`}
                    >
                      Edit
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-5 flex justify-between gap-2 text-[11px]">
                <span className="text-[#777]">Stock level</span>
                <strong>
                  {qty} / min {minimum}
                </strong>
              </div>
              <div
                role="meter"
                aria-label={`${product?.name || variants[0].productName} stock relative to minimum`}
                aria-valuemin={0}
                aria-valuemax={Math.max(minimum, qty, 1)}
                aria-valuenow={qty}
                aria-valuetext={`${qty} in stock, minimum ${minimum}`}
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e9edf2]"
              >
                <div
                  className={`h-full rounded-full ${
                    status === "In Stock"
                      ? "bg-blue-500"
                      : status === "Low Stock"
                        ? "bg-amber-500"
                        : "bg-red-500"
                  }`}
                  style={{
                    width: `${Math.min(100, (qty / Math.max(minimum, qty, 1)) * 100)}%`,
                  }}
                />
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                <div>
                  <strong className="text-xs">
                    {costError
                      ? "Unavailable"
                      : costLoading
                        ? "Loading…"
                        : displayCost === null
                          ? "Not recorded"
                          : formatMoney(displayCost, settings.currencySymbol)}
                  </strong>
                  <p className="mt-1 text-[10px] text-[#777]">
                    {cost === null
                      ? "Average unit cost"
                      : "Average received cost / unit"}
                  </p>
                  {!costError &&
                    !costLoading &&
                    cost === null &&
                    displayCost !== null && (
                      <details className="mt-1 text-[9px] text-[#777]">
                        <summary className="cursor-pointer">Cost basis</summary>
                        <p>
                          60% of{" "}
                          {historicalUnits
                            ? "selling price, recorded in reconstructed supplier history"
                            : soldItems.length
                              ? "quantity-weighted historical selling price"
                              : "current selling price"}
                          . Calculated value; no supplier receipt or stock
                          movement is created.
                        </p>
                      </details>
                    )}
                  {!historyError && !historyLoading && receivedQty > 0 && (
                    <p
                      className="mt-1 text-[9px] text-[#777]"
                      title="Total cost of received purchases divided by total units received, across this product's variants. Pending and sample purchases are excluded."
                    >
                      {`Based on ${receivedQty.toLocaleString()} units received · quantity-weighted`}
                    </p>
                  )}
                </div>
                <div>
                  <strong className="text-xs">
                    {product
                      ? formatMoney(product.price, settings.currencySymbol)
                      : "Not recorded"}
                  </strong>
                  <p className="mt-1 text-[10px] text-[#777]">Price</p>
                </div>
                <div>
                  <strong className="text-xs text-blue-600">
                    {ordersLoading
                      ? "Loading…"
                      : ordersError
                        ? "Unavailable"
                        : sold}
                  </strong>
                  <p className="mt-1 text-[10px] text-[#777]">
                    Sold · all locations
                  </p>
                </div>
              </div>
              {open &&
                product &&
                (editing.mode === "product" ? (
                  <ProductEditor
                    key={id}
                    product={product}
                    categories={[...new Set([...categories, product.category])]}
                    currencySymbol={settings.currencySymbol}
                    inventory={inventory.filter((row) => row.productId === id)}
                    warehouses={locations.map((location) => location.name)}
                    onSave={async (patch, stock) => {
                      await updateProduct(id, patch, stock)
                      setEditing(null)
                      notify(`${product.name} updated.`)
                    }}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <StockAdjustment
                    key={id}
                    product={product}
                    variants={variants}
                    onCancel={() => setEditing(null)}
                    onSave={async (variant, quantity) => {
                      await updateProduct(
                        id,
                        {
                          name: product.name,
                          category: product.category,
                          price: product.price,
                          material: product.material,
                          description: product.description,
                        },
                        [
                          {
                            size: variant.size,
                            color: variant.color,
                            warehouse: variant.warehouse,
                            qty: quantity,
                          },
                        ],
                      )
                      setEditing(null)
                      notify(`${variant.sku} stock set to ${quantity}.`)
                    }}
                  />
                ))}
            </Card>
          )
        })}
      </div>
      {!groups.length && (
        <Card>
          <p className="py-4 text-sm">No inventory matches these filters.</p>
        </Card>
      )}
    </div>
  )
}

function StockAdjustment({
  product,
  variants,
  onSave,
  onCancel,
}: {
  product: Product
  variants: InventoryItem[]
  onSave: (variant: InventoryItem, quantity: number) => Promise<void>
  onCancel: () => void
}) {
  const [selectedSku, setSelectedSku] = useState(variants[0].sku)
  const [saving, setSaving] = useState(false)
  const [quantity, setQuantity] = useState(String(variants[0].qty))
  const [error, setError] = useState("")
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const value = Number(quantity)
    if (!quantity.trim() || !Number.isSafeInteger(value) || value < 0) {
      setError("Enter a nonnegative whole quantity.")
      return
    }
    const variant = variants.find((item) => item.sku === selectedSku)
    if (!variant) {
      setError("This variant is no longer available. Select another variant.")
      return
    }
    setSaving(true)
    setError("")
    try {
      await onSave(variant, value)
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Supabase could not confirm this stock adjustment.",
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <form
      onSubmit={submit}
      aria-label={`Adjust stock for ${product.name}`}
      className="mt-5 border-t border-[#e2e2df] pt-4"
    >
      <Field label="Variant and warehouse">
        <select
          className="input w-full"
          value={selectedSku}
          disabled={saving}
          onChange={(event) => {
            const variant = variants.find(
              (item) => item.sku === event.target.value,
            )
            if (!variant) return
            setSelectedSku(variant.sku)
            setQuantity(String(variant.qty))
            setError("")
          }}
        >
          {variants.map((variant) => (
            <option
              key={`${variant.sku}-${variant.warehouse}`}
              value={variant.sku}
            >
              {variant.size} · {variant.color} · {variant.warehouse} (
              {variant.qty} in stock)
            </option>
          ))}
        </select>
      </Field>
      <Field label="New stock quantity">
        <input
          className="input"
          type="number"
          min="0"
          step="1"
          required
          disabled={saving}
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </Field>
      <p className="mb-3 text-xs text-[#777]">
        Manual count adjustments are saved to shared inventory after Supabase
        confirms the change. This does not create a supplier purchase.
      </p>
      {error && (
        <p role="alert" className="mb-3 text-xs text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button className="primary" disabled={saving}>
          {saving ? "Saving…" : "Save stock"}
        </button>
        <button
          className="secondary"
          type="button"
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
