import { createContext, ReactNode, useContext, useEffect, useState } from "react"
import { supabase } from "./lib/supabase"
import {
  CartItem,
  CustomerProfile,
  CustomerTier,
  InventoryItem,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  StaffMember,
  StoreLocation,
  StoreSettings,
} from "./types"

export const ASSETS_BASE = "/assets"
const STORAGE_KEY = "krahila_enterprise_store_v1"

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16)
  })
}

export function formatMoney(amount: number, symbol = "₱"): string {
  return `${symbol}${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function getTierFromSpend(spend: number): CustomerTier {
  if (spend >= 15000) return "Black"
  if (spend >= 10000) return "Platinum"
  if (spend >= 6000) return "Gold"
  if (spend >= 3000) return "Silver"
  return "Bronze"
}

export function getStockStatus(qty: number, reorderLevel: number): "In Stock" | "Low Stock" | "Out of Stock" {
  if (qty <= 0) return "Out of Stock"
  if (qty <= reorderLevel) return "Low Stock"
  return "In Stock"
}

const initialProducts: Product[] = [
  {
    id: "prod-trench",
    skuPrefix: "TL-CT",
    name: "Chelsea Wool Trench",
    category: "Outerwear",
    price: 1240,
    description:
      "Double-breasted tailored trench crafted from heavyweight Huddersfield Melton wool with horn buttons and storm flap.",
    material: "Premium Heavy-Weight Melton Wool",
    image: "b3cb1.png",
    detailImage: "71662.png",
    sizes: ["XS", "S", "M", "L"],
    colors: ["Emerald Green", "Charcoal Slate", "Camel Tan"],
    badge: "Signature",
  },
  {
    id: "prod-shearling",
    skuPrefix: "TL-SJ",
    name: "Suede Shearling Jacket",
    category: "Outerwear",
    price: 1850,
    description:
      "Supple lambskin suede exterior lined with dense curly shearling for structured warmth and clean architectural drape.",
    material: "100% Spanish Lambskin Shearling",
    image: "654f4.png",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Chestnut Suede", "Espresso"],
    badge: "Limited",
  },
  {
    id: "prod-denim",
    skuPrefix: "TL-DN",
    name: "Selvage Denim Utility Jacket",
    category: "Denim",
    price: 680,
    description:
      "14oz Japanese rope-dyed selvage denim jacket featuring pleated front utility pockets and reinforced copper hardware.",
    material: "14oz Kuroki Mill Selvage Denim",
    image: "faf81.png",
    detailImage: "b1660.png",
    sizes: ["XS", "S", "M", "L"],
    colors: ["Indigo", "Washed Slate"],
    badge: "Bestseller",
  },
  {
    id: "prod-cashmere",
    skuPrefix: "TL-SW",
    name: "Merino Knit Cashmere",
    category: "Tops",
    price: 490,
    description:
      "Fine-gauge Scottish cashmere and superfine merino blend crew knit with ribbed cuffs and breathable thermal loft.",
    material: "70% Merino Wool · 30% Cashmere",
    image: "285d2.png",
    sizes: ["XS", "S", "M", "L"],
    colors: ["Chalk White", "Charcoal Slate"],
  },
  {
    id: "prod-boxshirt",
    skuPrefix: "TL-SH",
    name: "Heavyweight Box Shirt",
    category: "Tops",
    price: 320,
    description:
      "Structured boxy overshirt cut from brushed organic cotton twill with concealed placket and felled seams.",
    material: "340gsm Organic Cotton Twill",
    image: "5bbb2.png",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Slate Gray", "Chalk White"],
  },
  {
    id: "prod-overcoat",
    skuPrefix: "TL-OC",
    name: "Tailored Wool Overcoat",
    category: "Outerwear",
    price: 980,
    description:
      "Single-breasted full-length overcoat with notch lapels, cupro lining, and balanced shoulder construction.",
    material: "100% Virgin Wool Gabardine",
    image: "b921c.png",
    sizes: ["S", "M", "L"],
    colors: ["Emerald Green", "Slate Gray"],
  },
]

const initialInventory: InventoryItem[] = [
  {
    sku: "TL-CT-EM-S",
    productId: "prod-trench",
    productName: "Chelsea Wool Trench",
    size: "S",
    color: "Emerald Green",
    warehouse: "Talisay Commercial Center (Unit 201)",
    qty: 15,
    reorderLevel: 40,
    image: "b921c.png",
  },
  {
    sku: "TL-CT-EM-M",
    productId: "prod-trench",
    productName: "Chelsea Wool Trench",
    size: "M",
    color: "Emerald Green",
    warehouse: "Talisay Commercial Center (Unit 201)",
    qty: 28,
    reorderLevel: 15,
    image: "b3cb1.png",
  },
  {
    sku: "TL-CT-SL-L",
    productId: "prod-trench",
    productName: "Chelsea Wool Trench",
    size: "L",
    color: "Charcoal Slate",
    warehouse: "Talisay Commercial Center (Unit 201)",
    qty: 22,
    reorderLevel: 15,
    image: "b3cb1.png",
  },
  {
    sku: "TL-SJ-CH-M",
    productId: "prod-shearling",
    productName: "Suede Shearling Jacket",
    size: "M",
    color: "Chestnut Suede",
    warehouse: "Talisay Commercial Center (Unit 201)",
    qty: 14,
    reorderLevel: 10,
    image: "654f4.png",
  },
  {
    sku: "TL-DN-IN-M",
    productId: "prod-denim",
    productName: "Selvage Denim Utility Jacket",
    size: "M",
    color: "Indigo",
    warehouse: "Metro Bacolod–Talisay Hub (Phase 2)",
    qty: 3,
    reorderLevel: 25,
    image: "b1660.png",
  },
  {
    sku: "TL-DN-IN-S",
    productId: "prod-denim",
    productName: "Selvage Denim Utility Jacket",
    size: "S",
    color: "Indigo",
    warehouse: "Metro Bacolod–Talisay Hub (Phase 2)",
    qty: 19,
    reorderLevel: 12,
    image: "faf81.png",
  },
  {
    sku: "TL-SW-CH-M",
    productId: "prod-cashmere",
    productName: "Merino Knit Cashmere",
    size: "M",
    color: "Chalk White",
    warehouse: "Talisay Commercial Center (Unit 201)",
    qty: 85,
    reorderLevel: 30,
    image: "285d2.png",
  },
  {
    sku: "TL-SH-SL-L",
    productId: "prod-boxshirt",
    productName: "Heavyweight Box Shirt",
    size: "L",
    color: "Slate Gray",
    warehouse: "Metro Bacolod–Talisay Hub (Phase 2)",
    qty: 110,
    reorderLevel: 20,
    image: "5bbb2.png",
  },
  {
    sku: "TL-OC-SL-M",
    productId: "prod-overcoat",
    productName: "Tailored Wool Overcoat",
    size: "M",
    color: "Slate Gray",
    warehouse: "Talisay Commercial Center (Unit 201)",
    qty: 24,
    reorderLevel: 10,
    image: "b921c.png",
  },
]

const initialOrders: Order[] = [
  {
    id: "ORD-9482",
    customerName: "Amélie Vautour",
    customerEmail: "amelie.vautour@atelier.fr",
    shippingAddress: "12 Rue de l’Odéon, Paris, France, 75006",
    phone: "+33 6 1234 5678",
    items: [
      {
        productId: "prod-trench",
        sku: "TL-CT-EM-M",
        name: "Chelsea Wool Trench",
        size: "M",
        color: "Emerald Green",
        qty: 1,
        unitPrice: 1240,
        image: "b3cb1.png",
      },
    ],
    subtotal: 1240,
    tax: 0,
    total: 1240,
    paymentMethod: "Debit/Credit",
    status: "Delivered",
    createdAt: "Oct 12, 2026, 2:40 PM",
    channel: "Online",
  },
  {
    id: "ORD-9481",
    customerName: "Marcus Vance",
    customerEmail: "m.vance@studio.io",
    shippingAddress: "48 Mercer Street, Suite 4B, New York, NY",
    phone: "+1 212 555 0194",
    items: [
      {
        productId: "prod-denim",
        sku: "TL-DN-IN-M",
        name: "Selvage Denim Utility Jacket",
        size: "M",
        color: "Indigo",
        qty: 1,
        unitPrice: 340,
        image: "faf81.png",
      },
    ],
    subtotal: 340,
    tax: 0,
    total: 340,
    paymentMethod: "Debit/Credit",
    status: "Shipped",
    createdAt: "Oct 13, 2026, 11:15 AM",
    channel: "Online",
  },
  {
    id: "ORD-9480",
    customerName: "Sophia Loren",
    customerEmail: "sophia@roma-style.it",
    shippingAddress: "Via Condotti 21, Rome, Italy",
    phone: "+39 06 555 8821",
    items: [
      {
        productId: "prod-cashmere",
        sku: "TL-SW-CH-M",
        name: "Merino Knit Cashmere",
        size: "M",
        color: "Chalk White",
        qty: 1,
        unitPrice: 490,
        image: "285d2.png",
      },
    ],
    subtotal: 490,
    tax: 0,
    total: 490,
    paymentMethod: "Bank Link",
    status: "Processing",
    createdAt: "Oct 14, 2026, 4:05 PM",
    channel: "Online",
  },
  {
    id: "ORD-9479",
    customerName: "Arthur Pendragon",
    customerEmail: "arthur@camelot.co.uk",
    shippingAddress: "14 Savile Row, Mayfair, London",
    phone: "+44 20 7946 0921",
    items: [
      {
        productId: "prod-overcoat",
        sku: "TL-OC-SL-M",
        name: "Tailored Wool Overcoat",
        size: "M",
        color: "Slate Gray",
        qty: 1,
        unitPrice: 980,
        image: "b921c.png",
      },
    ],
    subtotal: 980,
    tax: 0,
    total: 980,
    paymentMethod: "Cash Store",
    status: "Pending",
    createdAt: "Oct 15, 2026, 9:20 AM",
    channel: "POS",
  },
]

const initialCustomers: CustomerProfile[] = [
  {
    id: "cust-1",
    name: "Sébastien Tellier",
    email: "s.tellier@music.fr",
    phone: "+33 6 4412 8890",
    sizePref: "M (48)",
    fitPref: "Slim / Tailored",
    tier: "Platinum",
    totalSpend: 12450,
    shippingAddress: "12 Rue de l’Odéon, Paris, France",
    avatar: "07adf.png",
    memberSince: "Nov 2022",
  },
  {
    id: "cust-2",
    name: "Yuki Matsura",
    email: "yuki.m@tokyo.net",
    phone: "+81 90 1234 5678",
    sizePref: "XS (44)",
    fitPref: "Relaxed / Boxy",
    tier: "Gold",
    totalSpend: 8900,
    shippingAddress: "3-14-9 Minami-Aoyama, Minato-ku, Tokyo",
    avatar: "69faf.png",
    memberSince: "Mar 2023",
  },
  {
    id: "cust-3",
    name: "Clara Bow",
    email: "clara.bow@classic.com",
    phone: "+1 310 555 0147",
    sizePref: "S (46)",
    fitPref: "Tailored Classic",
    tier: "Silver",
    totalSpend: 4200,
    shippingAddress: "742 Melrose Ave, Los Angeles, CA",
    avatar: "8d149.png",
    memberSince: "Aug 2024",
  },
  {
    id: "cust-4",
    name: "John Fitz",
    email: "fitzgerald@prez.us",
    phone: "+1 617 555 0182",
    sizePref: "XL (52)",
    fitPref: "Structured Regular",
    tier: "Bronze",
    totalSpend: 1850,
    shippingAddress: "88 Beacon St, Boston, MA",
    avatar: "1e859.png",
    memberSince: "Jan 2025",
  },
  {
    id: "cust-5",
    name: "Amélie Vautour",
    email: "amelie.vautour@atelier.fr",
    phone: "+33 6 1234 5678",
    sizePref: "M (48)",
    fitPref: "Slim / Tailored",
    tier: "Gold",
    totalSpend: 6840,
    shippingAddress: "12 Rue de l’Odéon, Paris, France, 75006",
    avatar: "0b0e7.png",
    memberSince: "May 2024",
  },
]

const initialStaff: StaffMember[] = [
  {
    id: "staff-1",
    name: "Laurent Dupont",
    email: "laurent@krahilaline.com",
    role: "Admin",
    store: "All Outlets (HQ)",
    lastLogin: "Today, 9:40 AM",
    avatar: "1f7b7.png",
    active: true,
  },
  {
    id: "staff-2",
    name: "Marc Tremblay",
    email: "marc@krahilaline.com",
    role: "Warehouse Mgr",
    store: "Metro Bacolod–Talisay Hub",
    lastLogin: "Yesterday, 4:12 PM",
    avatar: "4405e.png",
    active: true,
  },
  {
    id: "staff-3",
    name: "Celine Dion",
    email: "celine@krahilaline.com",
    role: "Store Cashier",
    store: "Talisay Commercial Center",
    lastLogin: "Oct 28, 10:15 AM",
    avatar: "0b0e7.png",
    active: true,
  },
  {
    id: "staff-4",
    name: "Jean Jacques",
    email: "jean@krahilaline.com",
    role: "Store Cashier",
    store: "Metro Bacolod–Talisay Hub",
    lastLogin: "Oct 12, 09:30 AM",
    avatar: "6ab10.png",
    active: false,
  },
]

const initialLocations: StoreLocation[] = [
  {
    id: "loc-1",
    type: "Online Shop",
    name: "E-Commerce Main Store",
    address: "Talisay Commercial Center · Unit 201",
    status: "Active",
  },
  {
    id: "loc-2",
    type: "Boutique",
    name: "Krahila Flagship Boutique",
    address: "Talisay Commercial Center · Unit 201",
    status: "Active",
  },
  {
    id: "loc-3",
    type: "Warehouse",
    name: "Metro Bacolod–Talisay Hub",
    address: "Metro Bacolod–Talisay Hub (Phase 2)",
    status: "Active",
  },
]

const initialSettings: StoreSettings = {
  brandName: "KRAHILA CLOTHING LINE",
  tagline: "Premium Tailored Global Enterprise Systems",
  taxRate: 12,
  currencySymbol: "₱",
  realtimeSync: true,
  lowStockAlerts: true,
}

interface PersistedState {
  products: Product[]
  inventory: InventoryItem[]
  orders: Order[]
  customers: CustomerProfile[]
  staff: StaffMember[]
  locations: StoreLocation[]
  cart: CartItem[]
  activeCustomerId: string
  settings: StoreSettings
}

const defaultState: PersistedState = {
  products: initialProducts,
  inventory: initialInventory,
  orders: initialOrders,
  customers: initialCustomers,
  staff: initialStaff,
  locations: initialLocations,
  cart: [],
  activeCustomerId: "cust-5",
  settings: initialSettings,
}

function loadState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    return { ...defaultState, ...parsed }
  } catch {
    return defaultState
  }
}

interface StoreContextValue extends PersistedState {
  activeCustomer: CustomerProfile
  setActiveCustomerId: (id: string) => void
  registerCustomer: (input: {
    name: string
    email: string
    phone: string
    shippingAddress: string
    sizePref?: string
  }) => CustomerProfile
  updateCustomerProfile: (id: string, patch: Partial<CustomerProfile>) => void
  addToCart: (item: CartItem) => void
  updateCartQty: (sku: string, size: string, color: string, qty: number) => void
  removeFromCart: (sku: string, size: string, color: string) => void
  clearCart: () => void
  placeOrder: (input: {
    customerName: string
    customerEmail: string
    shippingAddress: string
    phone: string
    items: OrderItem[]
    paymentMethod: string
    channel: "Online" | "POS"
  }) => Order
  updateOrderStatus: (orderId: string, status: OrderStatus) => void
  addProduct: (
    product: Omit<Product, "id">,
    initialQty: number,
    warehouse: string,
  ) => void
  restockInventory: (sku: string, addQty: number) => void
  toggleStaffActive: (id: string) => void
  inviteStaff: (member: Omit<StaffMember, "id" | "lastLogin" | "avatar" | "active">) => void
  addLocation: (loc: Omit<StoreLocation, "id" | "status">) => void
  updateSettings: (patch: Partial<StoreSettings>) => void
  getVariantStock: (productId: string, size: string, color: string) => number
  getProductTotalStock: (productId: string) => number
  resetDemoData: () => void
}

const StoreContext = createContext<StoreContextValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PersistedState>(loadState)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage quota errors
    }
  }, [state])

  useEffect(() => {
    let cancelled = false
    async function syncFromSupabase() {
      const [custRes, staffRes] = await Promise.all([
        supabase.from("customers").select("*"),
        supabase.from("staff").select("*"),
      ])
      if (cancelled) return

      if (custRes.data && custRes.data.length > 0) {
        setState((s) => {
          const existingEmails = new Set(s.customers.map((c) => c.email))
          const mapped: CustomerProfile[] = custRes.data
            .filter((row) => !row.email || !existingEmails.has(row.email))
            .map((row) => ({
              id: row.id,
              name: row.name,
              email: row.email || "",
              phone: row.phone || "+63 917 000 0000",
              sizePref: row.size_pref || "M",
              fitPref: row.fit_pref || "Tailored",
              tier: row.tier || "Bronze",
              totalSpend: Number(row.total_spend) || 0,
              shippingAddress: row.shipping_address || "",
              avatar: row.avatar || "07adf.png",
              memberSince: row.member_since || new Date().toISOString().slice(0, 10),
            }))
          return mapped.length > 0 ? { ...s, customers: [...s.customers, ...mapped] } : s
        })
      }

      if (staffRes.data && staffRes.data.length > 0) {
        setState((s) => {
          const existingEmails = new Set(s.staff.map((m) => m.email))
          const mapped: StaffMember[] = staffRes.data
            .filter((row) => !row.email || !existingEmails.has(row.email))
            .map((row) => ({
              id: row.id,
              name: row.name,
              email: row.email || "",
              role: row.role || "Staff",
              store: row.store || "Main",
              lastLogin: row.last_login || new Date().toISOString().slice(0, 10),
              avatar: row.avatar || "07adf.png",
              active: row.active ?? true,
            }))
          return mapped.length > 0 ? { ...s, staff: [...s.staff, ...mapped] } : s
        })
      }
    }
    syncFromSupabase().catch(() => {
      // keep local state if Supabase is unreachable or RLS blocks anonymous reads
    })
    return () => {
      cancelled = true
    }
  }, [])

  const activeCustomer =
    state.customers.find((c) => c.id === state.activeCustomerId) ||
    state.customers[0]

  const setActiveCustomerId = (id: string) => {
    setState((s) => ({ ...s, activeCustomerId: id }))
  }

  const registerCustomer: StoreContextValue["registerCustomer"] = (input) => {
    const normalizedEmail = input.email.trim().toLowerCase()
    const existing = state.customers.find(
      (c) => c.email.trim().toLowerCase() === normalizedEmail,
    )
    if (existing) {
      setState((s) => ({ ...s, activeCustomerId: existing.id }))
      return existing
    }

    const newCustomer: CustomerProfile = {
      id: generateUuid(),
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone.trim() || "+63 917 000 0000",
      sizePref: input.sizePref || "M (48)",
      fitPref: "Tailored",
      tier: "Bronze",
      totalSpend: 0,
      shippingAddress: input.shippingAddress.trim() || "Manila, Philippines",
      avatar: "07adf.png",
      memberSince: "Dec 2026",
    }
    setState((s) => ({
      ...s,
      customers: [newCustomer, ...s.customers],
      activeCustomerId: newCustomer.id,
    }))
    Promise.resolve(
      supabase.from("customers").insert({
        id: newCustomer.id,
        name: newCustomer.name,
        email: newCustomer.email,
        phone: newCustomer.phone,
        size_pref: newCustomer.sizePref,
        fit_pref: newCustomer.fitPref,
        tier: newCustomer.tier,
        total_spend: newCustomer.totalSpend,
        shipping_address: newCustomer.shippingAddress,
        avatar: newCustomer.avatar,
        member_since: newCustomer.memberSince,
      }),
    ).catch(() => {
      // keep local account active if Supabase is unreachable or rejects insert
    })
    return newCustomer
  }

  const updateCustomerProfile = (
    id: string,
    patch: Partial<CustomerProfile>,
  ) => {
    setState((s) => ({
      ...s,
      customers: s.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }))
    Promise.resolve(
      supabase
        .from("customers")
        .update({
          ...(patch.name !== undefined && { name: patch.name }),
          ...(patch.email !== undefined && { email: patch.email }),
          ...(patch.phone !== undefined && { phone: patch.phone }),
          ...(patch.sizePref !== undefined && { size_pref: patch.sizePref }),
          ...(patch.fitPref !== undefined && { fit_pref: patch.fitPref }),
          ...(patch.shippingAddress !== undefined && {
            shipping_address: patch.shippingAddress,
          }),
        })
        .eq("id", id),
    ).catch(() => {
      // keep local update if Supabase is unreachable
    })
  }

  const addToCart = (item: CartItem) => {
    setState((s) => {
      const existing = s.cart.find(
        (c) =>
          c.productId === item.productId &&
          c.size === item.size &&
          c.color === item.color,
      )
      if (existing) {
        return {
          ...s,
          cart: s.cart.map((c) =>
            c.productId === item.productId &&
            c.size === item.size &&
            c.color === item.color
              ? { ...c, qty: c.qty + item.qty }
              : c,
          ),
        }
      }
      return { ...s, cart: [...s.cart, item] }
    })
  }

  const updateCartQty = (
    sku: string,
    size: string,
    color: string,
    qty: number,
  ) => {
    setState((s) => ({
      ...s,
      cart:
        qty <= 0
          ? s.cart.filter(
              (c) => !(c.sku === sku && c.size === size && c.color === color),
            )
          : s.cart.map((c) =>
              c.sku === sku && c.size === size && c.color === color
                ? { ...c, qty }
                : c,
            ),
    }))
  }

  const removeFromCart = (sku: string, size: string, color: string) => {
    setState((s) => ({
      ...s,
      cart: s.cart.filter(
        (c) => !(c.sku === sku && c.size === size && c.color === color),
      ),
    }))
  }

  const clearCart = () => {
    setState((s) => ({ ...s, cart: [] }))
  }

  const placeOrder: StoreContextValue["placeOrder"] = (input) => {
    const subtotal = input.items.reduce(
      (sum, item) => sum + item.unitPrice * item.qty,
      0,
    )
    const tax = Math.round(subtotal * (state.settings.taxRate / 100) * 100) / 100
    const total = Math.round((subtotal + tax) * 100) / 100
    const nextNum = 9483 + state.orders.length
    const order: Order = {
      id: `ORD-${nextNum}`,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      shippingAddress: input.shippingAddress,
      phone: input.phone,
      items: input.items,
      subtotal,
      tax,
      total,
      paymentMethod: input.paymentMethod,
      status: input.channel === "POS" ? "Delivered" : "Pending",
      createdAt: new Date().toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
      channel: input.channel,
    }

    supabase
      .from("orders")
      .insert({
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
      })
      .then(() => {})

    setState((s) => {
      // Deduct inventory matching productId + size + color (or fallback to productId)
      const nextInventory = s.inventory.map((inv) => {
        const matched = input.items.find(
          (item) =>
            item.productId === inv.productId &&
            item.size === inv.size &&
            item.color === inv.color,
        )
        if (matched) {
          return { ...inv, qty: Math.max(0, inv.qty - matched.qty) }
        }
        return inv
      })

      // Update customer spend or add customer if new
      const existingCust = s.customers.find(
        (c) =>
          c.email.toLowerCase() === input.customerEmail.toLowerCase() ||
          c.name.toLowerCase() === input.customerName.toLowerCase(),
      )

      const nextCustomers = existingCust
        ? s.customers.map((c) => {
            if (c.id !== existingCust.id) return c
            const nextSpend = c.totalSpend + total
            return {
              ...c,
              totalSpend: nextSpend,
              tier: getTierFromSpend(nextSpend),
            }
          })
        : [
            {
              id: generateUuid(),
              name: input.customerName,
              email: input.customerEmail,
              phone: input.phone || "+63 917 000 0000",
              sizePref: input.items[0]?.size || "M",
              fitPref: "Standard",
              tier: getTierFromSpend(total),
              totalSpend: total,
              shippingAddress: input.shippingAddress,
              avatar: "07adf.png",
              memberSince: "Dec 2026",
            },
            ...s.customers,
          ]

      return {
        ...s,
        orders: [order, ...s.orders],
        inventory: nextInventory,
        customers: nextCustomers,
        cart: input.channel === "Online" ? [] : s.cart,
      }
    })

    return order
  }

  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    setState((s) => ({
      ...s,
      orders: s.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
    }))
  }

  const addProduct = (
    product: Omit<Product, "id">,
    initialQty: number,
    warehouse: string,
  ) => {
    const id = `prod-${Date.now()}`
    const newProd: Product = { ...product, id }
    const defaultSize = product.sizes[0] || "M"
    const defaultColor = product.colors[0] || "Black"
    const sku = `${product.skuPrefix}-${defaultColor.slice(0, 2).toUpperCase()}-${defaultSize}`
    const newInv: InventoryItem = {
      sku,
      productId: id,
      productName: product.name,
      size: defaultSize,
      color: defaultColor,
      warehouse,
      qty: initialQty,
      reorderLevel: 15,
      image: product.image,
    }
    setState((s) => ({
      ...s,
      products: [newProd, ...s.products],
      inventory: [newInv, ...s.inventory],
    }))
  }

  const restockInventory = (sku: string, addQty: number) => {
    setState((s) => ({
      ...s,
      inventory: s.inventory.map((inv) =>
        inv.sku === sku ? { ...inv, qty: Math.max(0, inv.qty + addQty) } : inv,
      ),
    }))
  }

  const toggleStaffActive = (id: string) => {
    setState((s) => ({
      ...s,
      staff: s.staff.map((m) =>
        m.id === id ? { ...m, active: !m.active } : m,
      ),
    }))
  }

  const inviteStaff: StoreContextValue["inviteStaff"] = (member) => {
    const newMember: StaffMember = {
      ...member,
      id: generateUuid(),
      lastLogin: "Pending Invite",
      avatar: "6ab10.png",
      active: true,
    }
    setState((s) => ({ ...s, staff: [newMember, ...s.staff] }))
  }

  const addLocation = (loc: Omit<StoreLocation, "id" | "status">) => {
    setState((s) => ({
      ...s,
      locations: [
        ...s.locations,
        { ...loc, id: `loc-${Date.now()}`, status: "Active" },
      ],
    }))
  }

  const updateSettings = (patch: Partial<StoreSettings>) => {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }))
  }

  const getVariantStock = (
    productId: string,
    size: string,
    color: string,
  ): number => {
    const exact = state.inventory.find(
      (i) => i.productId === productId && i.size === size && i.color === color,
    )
    if (exact) return exact.qty
    // If variant isn't explicitly tracked in inventory table yet, fall back to product's available stock
    const sameProd = state.inventory.filter((i) => i.productId === productId)
    if (sameProd.length === 0) return 12
    return Math.max(4, Math.floor(sameProd[0].qty / 2))
  }

  const getProductTotalStock = (productId: string): number => {
    const rows = state.inventory.filter((i) => i.productId === productId)
    if (rows.length === 0) return 12
    return rows.reduce((sum, r) => sum + r.qty, 0)
  }

  const resetDemoData = () => {
    setState(defaultState)
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
  }

  return (
    <StoreContext.Provider
      value={{
        ...state,
        activeCustomer,
        setActiveCustomerId,
        registerCustomer,
        updateCustomerProfile,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        placeOrder,
        updateOrderStatus,
        addProduct,
        restockInventory,
        toggleStaffActive,
        inviteStaff,
        addLocation,
        updateSettings,
        getVariantStock,
        getProductTotalStock,
        resetDemoData,
      }}
    >
      {children}
    </StoreContext.Provider>
  )
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error("useStore must be used inside StoreProvider")
  return ctx
}
