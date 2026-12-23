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
  | "Suppliers"
  | "Transactions"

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
  images?: string[]
  colorHex?: string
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
  sample?: boolean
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
  paymentStatus?: string
  refundedSubtotal?: number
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

export interface Supplier {
  id: string
  name: string
  email: string
  phone: string
  address: string
  active: boolean
}

export interface PurchaseOrder {
  id: string
  supplierId: string
  sku: string
  quantity: number
  unitCost: number
  createdAt: string
  receivedAt?: string
}


export interface VariantStockChange {
  size: string
  color: string
  warehouse: string
  qty: number
}
