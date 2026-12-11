export type PortalMode = "customer" | "admin"

export type AdminPage =
  | "Dashboard"
  | "Products"
  | "Inventory"
  | "Customers"
  | "Sales"
  | "Reports"
  | "Settings"
  | "Staff"

export type CustomerPage = "Storefront" | "ProductDetail" | "Cart" | "Orders" | "Account"

export type OrderStatus = "Pending" | "Processing" | "Shipped" | "Delivered" | "Voided"

export type CustomerTier = "Bronze" | "Silver" | "Gold" | "Platinum" | "Black"

export interface Product {
  id: string
  skuPrefix: string
  name: string
  category: string
  price: number
  description: string
  material: string
  image: string
  detailImage?: string
  sizes: string[]
  colors: string[]
  badge?: string
}

export interface InventoryItem {
  sku: string
  productId: string
  productName: string
  size: string
  color: string
  warehouse: string
  qty: number
  reorderLevel: number
  image: string
}

export interface OrderItem {
  productId: string
  sku: string
  name: string
  size: string
  color: string
  qty: number
  unitPrice: number
  image: string
}

export interface Order {
  id: string
  customerName: string
  customerEmail: string
  shippingAddress: string
  phone: string
  items: OrderItem[]
  subtotal: number
  tax: number
  total: number
  paymentMethod: string
  status: OrderStatus
  createdAt: string
  channel: "Online" | "POS"
}

export interface CustomerProfile {
  id: string
  name: string
  email: string
  phone: string
  sizePref: string
  fitPref: string
  tier: CustomerTier
  totalSpend: number
  shippingAddress: string
  avatar: string
  memberSince: string
}

export interface StaffMember {
  id: string
  name: string
  email: string
  role: string
  store: string
  lastLogin: string
  avatar: string
  active: boolean
}

export interface StoreLocation {
  id: string
  type: string
  name: string
  address: string
  status: string
}

export interface CartItem {
  productId: string
  sku: string
  name: string
  size: string
  color: string
  qty: number
  unitPrice: number
  image: string
}

export interface StoreSettings {
  brandName: string
  tagline: string
  taxRate: number
  currencySymbol: string
  realtimeSync: boolean
  lowStockAlerts: boolean
}
