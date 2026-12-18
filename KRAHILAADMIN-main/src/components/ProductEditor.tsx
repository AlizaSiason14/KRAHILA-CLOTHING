import { FormEvent, useState } from "react"
import { InventoryItem, Product, VariantStockChange } from "../types"
import { Field } from "./ui"

type ProductPatch = Pick<Product, "name" | "category" | "price" | "material" | "description">

export function ProductEditor({
  product,
  categories,
  currencySymbol,
  inventory,
  warehouses,
  onSave,
  onCancel,
}: {
  product: Product
  categories: string[]
  currencySymbol: string
  inventory: InventoryItem[]
  warehouses: string[]
  onSave: (
    patch: ProductPatch,
    stockChanges: VariantStockChange[],
  ) => Promise<void>
  onCancel: () => void
}) {
  const [name, setName] = useState(product.name)
  const [category, setCategory] = useState(product.category)
  const [price, setPrice] = useState(String(product.price))
  const [material, setMaterial] = useState(product.material)
  const [description, setDescription] = useState(product.description)
  const locations = [
    ...new Set([...warehouses, ...inventory.map((item) => item.warehouse)]),
  ]
  const [warehouse, setWarehouse] = useState(
    inventory[0]?.warehouse || locations[0] || "",
  )
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const amount = Number(price)
    if (
      !name.trim() ||
      !category.trim() ||
      !price.trim() ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      setError("Enter a name, category, and a valid nonnegative price.")
      return
    }
    const stockChanges = Object.entries(quantities)
      .filter(([, value]) => value.trim() !== "")
      .map(([key, value]) => {
        const [location, size, color] = JSON.parse(key) as string[]
        return { warehouse: location, size, color, qty: Number(value) }
      })
    if (
      stockChanges.some(
        (change) => !Number.isSafeInteger(change.qty) || change.qty < 0,
      )
    ) {
      setError("Stock quantities must be nonnegative whole numbers.")
      return
    }
    setSaving(true)
    try {
      await onSave(
        {
          name: name.trim(),
          category,
          price: Math.round(amount * 100) / 100,
          material: material.trim(),
          description: description.trim(),
        },
        stockChanges,
      )
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to save product",
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      aria-label="Edit product"
      onSubmit={submit}
      className="my-4 rounded-lg border border-[#006b47] p-4"
    >
      <h3 className="mb-3 font-semibold">Edit {product.name}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Product name">
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={200}
          />
        </Field>
        <Field label="Product category">
          <select
            className="input"
            aria-label="Product category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {[...new Set([...categories, product.category])].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </Field>
        <Field label={`Product price (${currencySymbol})`}>
          <input
            className="input"
            type="number"
            min="0"
            step="0.01"
            required
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </Field>
        <Field label="Product material">
          <input
            className="input"
            value={material}
            onChange={(event) => setMaterial(event.target.value)}
            maxLength={300}
          />
        </Field>
      </div>
      <Field label="Product description">
        <textarea
          className="input h-24 py-2"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={3000}
        />
      </Field>
      <h4 className="mb-2 font-semibold">Stock quantities</h4>
      <Field label="Stock location">
        <select
          className="input"
          aria-label="Stock location"
          value={warehouse}
          onChange={(event) => setWarehouse(event.target.value)}
        >
          {locations.map((location) => (
            <option key={location}>{location}</option>
          ))}
        </select>
      </Field>
      <p className="mb-3">
        Enter the total stock at this location for each variant you want to
        update.
      </p>
      <div className="mb-4 overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Size</th>
              {product.colors.map((color) => (
                <th key={color}>{color}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {product.sizes.map((size) => (
              <tr key={size}>
                <th scope="row">{size}</th>
                {product.colors.map((color) => {
                  const key = JSON.stringify([warehouse, size, color])
                  const rows = inventory.filter(
                    (item) =>
                      item.warehouse === warehouse &&
                      item.size === size &&
                      item.color === color,
                  )
                  const current = rows.length
                    ? String(rows.reduce((sum, item) => sum + item.qty, 0))
                    : ""
                  return (
                    <td key={color}>
                      <input
                        className="input min-w-20"
                        type="number"
                        min="0"
                        step="1"
                        disabled={!warehouse}
                        placeholder="Not tracked"
                        aria-label={`${size} ${color} stock`}
                        value={quantities[key] ?? current}
                        onChange={(event) =>
                          setQuantities((values) => ({
                            ...values,
                            [key]: event.target.value,
                          }))
                        }
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && (
        <p role="alert" className="mb-3 text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button className="primary" type="submit" disabled={saving}>
          Save product
        </button>
        <button className="secondary" type="button" onClick={onCancel}>
          Cancel editing
        </button>
      </div>
    </form>
  )
}
