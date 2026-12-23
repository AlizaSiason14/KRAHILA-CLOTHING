import { supabase } from "./supabase"
import type { InventoryItem, Product } from "../types"

export async function loadCatalog() {
  const [products, inventory] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("inventory").select("*"),
  ])
  if (products.error || inventory.error)
    throw new Error("Unable to load the Supabase catalog")
  return {
    products: products.data.map(
      (row) =>
        ({
          id: row.id,
          skuPrefix: row.sku_prefix,
          name: row.name,
          category: row.category,
          price: Number(row.price),
          description: row.description || "",
          material: row.material || "",
          image: row.image || "",
          images: row.images || [],
          colorHex: row.color_hex || undefined,
          detailImage: row.detail_image || undefined,
          sizes: row.sizes || [],
          colors: row.colors || [],
          badge: row.badge || undefined,
        }) satisfies Product,
    ),
    inventory: inventory.data.map(
      (row) =>
        ({
          sku: row.sku,
          productId: row.product_id,
          productName: products.data.find(product => product.id === row.product_id)?.name || row.product_name,
          size: row.size,
          color: row.color,
          warehouse: row.warehouse,
          qty: row.qty,
          reorderLevel: row.reorder_level,
          image: row.image,
        }) satisfies InventoryItem,
    ),
  }
}

let revision = 0
let writing = false
export const catalogRevision = () => revision
export const catalogIsWriting = () => writing

export async function mutateCatalog<T extends {
  error: { message: string } | null
},>(operation: () => PromiseLike<T>) {
  if (writing) throw new Error("Wait for the current product change to finish.")
  writing = true
  revision++
  try {
    const result = await operation()
    const { error } = result
    if (error)
      throw new Error(
        `Supabase could not confirm the product change. ${error.message}`,
      )
    return result
  } finally {
    writing = false
    revision++
  }
}

export async function saveProduct(
  product: Product,
  inventory: InventoryItem[],
) {
  await mutateCatalog(() =>
    supabase.rpc("save_catalog_product", {
      product: {
        id: product.id,
        sku_prefix: product.skuPrefix,
        name: product.name,
        category: product.category,
        price: product.price,
        description: product.description,
        material: product.material,
        image: product.image,
        images: product.images || [],
        color_hex: product.colorHex,
        detail_image: product.detailImage,
        sizes: product.sizes,
        colors: product.colors,
        badge: product.badge,
      },
      variants: inventory.map((item) => ({
        sku: item.sku,
        product_id: product.id,
        product_name: product.name,
        size: item.size,
        color: item.color,
        warehouse: item.warehouse,
        qty: item.qty,
        reorder_level: item.reorderLevel,
        image: item.image,
      })),
    }),
  )
}

export async function removeProduct(id: string) {
  await mutateCatalog(() =>
    supabase.rpc("delete_catalog_product", { product_id: id }),
  )
}
