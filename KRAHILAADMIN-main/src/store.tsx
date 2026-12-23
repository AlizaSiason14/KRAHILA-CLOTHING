import {
  adjustSharedStock,
  createSharedPurchase,
  loadPurchasing,
  receiveSharedPurchase,
  saveSharedCategory,
  saveSharedSupplier,
} from "./lib/purchasing"
import { fetchOrders, orderToRow, orderFromRow } from "./lib/orders"
import {
  createContext,
  useCallback,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import { supabase } from "./lib/supabase"
import {
  loadCatalog,
  saveProduct,
  removeProduct,
  catalogRevision,
  catalogIsWriting,
} from "./lib/product-sync"
import {
  VariantStockChange,
  Supplier,
  PurchaseOrder,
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

export function getImageUrl(image: string): string {
  return /^(data:image\/|https?:\/\/|blob:|\/)/.test(image)
    ? image
    : `${ASSETS_BASE}/${image}`
}
const STORAGE_KEY = "krahila_enterprise_store_v1"

function generateUuid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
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

export function getStockStatus(
  qty: number,
  reorderLevel: number,
): "In Stock" | "Low Stock" | "Out of Stock" {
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
  categories: string[]
  suppliers: Supplier[]
  purchases: PurchaseOrder[]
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
  categories: [
    "Shirts",
    "Trousers",
    "Dresses",
    "Jackets",
    "Knitwear",
    "Denim",
    "Tops",
    "Apparel",
    "Outerwear",
    "Activewear",
    "Accessories",
  ],
  suppliers: [],
  purchases: [],
  products: initialProducts,
  inventory: initialInventory,
  orders: [],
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
    if (raw && !window.localStorage.getItem(`${STORAGE_KEY}_before_supabase`)) {
      window.localStorage.setItem(`${STORAGE_KEY}_before_supabase`, raw)
    }
    if (!raw) return defaultState
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    if (
      (parsed.suppliers?.length ||
        parsed.purchases?.length ||
        parsed.categories?.length) &&
      !window.localStorage.getItem(`${STORAGE_KEY}_before_shared_purchasing`)
    )
      window.localStorage.setItem(
        `${STORAGE_KEY}_before_shared_purchasing`,
        raw,
      )
    return {
      ...defaultState,
      ...parsed,
      orders: [],
      suppliers: [],
      purchases: [],
      categories: defaultState.categories,
    }
  } catch {
    return defaultState
  }
}

interface StoreContextValue extends PersistedState {
  categoriesError: string
  catalogLoading: boolean
  catalogError: string
  addCategory: (name: string) => Promise<void>
  saveSupplier: (supplier: Supplier) => Promise<void>
  addPurchase: (purchase: PurchaseOrder) => Promise<void>
  receivePurchase: (id: string) => Promise<void>
  refreshPurchasing: () => Promise<void>
  purchasingLoading: boolean
  purchasingSaving: boolean
  purchasingError: string
  importSampleTransactions: () => Promise<void>
  refreshOrders: () => Promise<void>
  ordersLoading: boolean
  ordersSaving: boolean
  ordersError: string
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
  }) => Promise<Order | null>
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<boolean>
  addProduct: (
    product: Omit<Product, "id">,
    initialQty: number,
    warehouse: string,
  ) => Promise<string>
  updateProduct: (
    id: string,
    patch: Pick<Product, "name" | "category" | "price" | "material" | "description">,
    stockChanges: VariantStockChange[],
  ) => Promise<void>
  deleteProduct: (id: string) => Promise<boolean>
  restockInventory: (
    sku: string,
    addQty: number,
    adjustmentId: string,
  ) => Promise<void>
  toggleStaffActive: (id: string) => void
  inviteStaff: (
    member: Omit<StaffMember, "id" | "lastLogin" | "avatar" | "active">,
  ) => void
  addLocation: (loc: Omit<StoreLocation, "id" | "status">) => void
  updateSettings: (patch: Partial<StoreSettings>) => void
  getVariantStock: (productId: string, size: string, color: string) => number
  getProductTotalStock: (productId: string) => number
  resetLocalPreferences: () => void
}

const StoreContext = createContext<StoreContextValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PersistedState>(loadState)
  const [catalogError, setCatalogError] = useState("")
  const [catalogLoading, setCatalogLoading] = useState(true)
  useEffect(() => {
    let cancelled = false
    async function refresh() {
      try {
        if (catalogIsWriting()) return
        const revision = catalogRevision()
        const catalog = await loadCatalog()
        if (!cancelled && revision === catalogRevision()) {
          setState((current) => ({ ...current, ...catalog }))
          setCatalogError("")
        }
      } catch (error) {
        if (!cancelled)
          setCatalogError(
            error instanceof Error ? error.message : "Catalog unavailable",
          )
      } finally {
        if (!cancelled) setCatalogLoading(false)
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener("focus", refresh)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      window.removeEventListener("focus", refresh)
    }
  }, [])

  const [categoriesError, setCategoriesError] = useState("")
  const categoryRevision = useRef(0)
  useEffect(() => {
    let mounted = true
    let request = 0
    async function refresh() {
      const id = ++request
      const revision = categoryRevision.current
      const result = await supabase
        .from("categories")
        .select("name")
        .order("name")
      if (!mounted || id !== request || revision !== categoryRevision.current)
        return
      if (result.error) {
        setCategoriesError(
          `Unable to load shared categories. ${result.error.message}`,
        )
        return
      }
      setState((current) => ({
        ...current,
        categories: [
          ...new Set([
            ...defaultState.categories,
            ...(result.data || []).map((row) => String(row.name)),
          ]),
        ],
      }))
      setCategoriesError("")
    }
    void refresh()
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener("focus", refresh)
    return () => {
      mounted = false
      window.clearInterval(timer)
      window.removeEventListener("focus", refresh)
    }
  }, [])

  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersSaving, setOrdersSaving] = useState(false)
  const [ordersError, setOrdersError] = useState("")
  const orderMutation = useRef(false)
  const ordersRequest = useRef(0)

  const refreshOrders = async () => {
    const request = ++ordersRequest.current
    setOrdersLoading(true)
    setOrdersError("")
    try {
      const orders = await fetchOrders()
      if (request === ordersRequest.current) setState((s) => ({ ...s, orders }))
    } catch (error) {
      if (request === ordersRequest.current)
        setOrdersError(
          error instanceof Error
            ? error.message
            : "Unable to load Supabase orders.",
        )
    } finally {
      if (request === ordersRequest.current) setOrdersLoading(false)
    }
  }

  useEffect(() => {
    void refreshOrders()
    const refreshIfIdle = () => {
      if (!orderMutation.current) void refreshOrders()
    }
    const timer = window.setInterval(refreshIfIdle, 30000)
    window.addEventListener("focus", refreshIfIdle)
    return () => {
      ordersRequest.current++
      window.clearInterval(timer)
      window.removeEventListener("focus", refreshIfIdle)
    }
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...state, orders: [], suppliers: [], purchases: [] }),
      )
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
              memberSince:
                row.member_since || new Date().toISOString().slice(0, 10),
            }))
          return mapped.length > 0
            ? { ...s, customers: [...s.customers, ...mapped] }
            : s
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
              lastLogin:
                row.last_login || new Date().toISOString().slice(0, 10),
              avatar: row.avatar || "07adf.png",
              active: row.active ?? true,
            }))
          return mapped.length > 0
            ? { ...s, staff: [...s.staff, ...mapped] }
            : s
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

  const [purchasingLoading, setPurchasingLoading] = useState(true)
  const [purchasingSaving, setPurchasingSaving] = useState(false)
  const [purchasingError, setPurchasingError] = useState("")
  const purchasingMutation = useRef(false)
  const purchasingRequest = useRef(0)

  const refreshPurchasing = useCallback(async () => {
    if (purchasingMutation.current) return
    const request = ++purchasingRequest.current
    setPurchasingLoading(true)
    try {
      const shared = await loadPurchasing()
      if (request === purchasingRequest.current) {
        setState((current) => ({ ...current, ...shared }))
        setPurchasingError("")
      }
    } catch (error) {
      if (request === purchasingRequest.current)
        setPurchasingError(
          error instanceof Error
            ? error.message
            : "Unable to load purchasing records.",
        )
    } finally {
      if (request === purchasingRequest.current) setPurchasingLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshPurchasing()
    const timer = window.setInterval(refreshPurchasing, 30000)
    window.addEventListener("focus", refreshPurchasing)
    const { data } = supabase.auth.onAuthStateChange(() => {
      setTimeout(() => {
        void refreshPurchasing()
        void refreshOrders()
      }, 0)
    })
    return () => {
      purchasingRequest.current++
      window.clearInterval(timer)
      window.removeEventListener("focus", refreshPurchasing)
      data.subscription.unsubscribe()
    }
  }, [refreshPurchasing])

  const changePurchasing = async (operation: () => Promise<void>) => {
    if (purchasingMutation.current)
      throw new Error("Wait for the current purchasing change to finish.")
    purchasingMutation.current = true
    purchasingRequest.current++
    setPurchasingLoading(false)
    setPurchasingSaving(true)
    try {
      await operation()
      setPurchasingError("")
    } catch (error) {
      setPurchasingError(
        error instanceof Error
          ? error.message
          : "Unable to save purchasing records.",
      )
      throw error
    } finally {
      purchasingMutation.current = false
      setPurchasingSaving(false)
    }
  }

  const addCategory = async (name: string) => {
    categoryRevision.current++
    try {
      const saved = await saveSharedCategory(name)
      setState((current) => ({
        ...current,
        categories: [...new Set([...current.categories, saved])],
      }))
      setCategoriesError("")
    } finally {
      categoryRevision.current++
    }
  }

  const saveSupplier = async (supplier: Supplier) =>
    changePurchasing(async () => {
      const saved = await saveSharedSupplier(supplier)
      setState((current) => ({
        ...current,
        suppliers: [
          ...current.suppliers.filter((item) => item.id !== saved.id),
          saved,
        ],
      }))
    })

  const addPurchase = async (purchase: PurchaseOrder) =>
    changePurchasing(async () => {
      const saved = await createSharedPurchase(purchase)
      setState((current) => ({
        ...current,
        purchases: [
          saved,
          ...current.purchases.filter((item) => item.id !== saved.id),
        ],
      }))
    })

  const receivePurchase = async (id: string) =>
    changePurchasing(async () => {
      const saved = await receiveSharedPurchase(id)
      setState((current) => ({
        ...current,
        purchases: current.purchases.map((item) =>
          item.id === saved.id ? saved : item,
        ),
      }))
      try {
        const catalog = await loadCatalog()
        setState((current) => ({ ...current, ...catalog }))
      } catch {
        throw new Error(
          "Receipt was saved in Supabase. Refresh the catalog to see updated stock.",
        )
      }
    })

  const importSampleTransactions = async () => {
    if (orderMutation.current || !state.products.length) return
    orderMutation.current = true
    setOrdersSaving(true)
    setOrdersError("")
    try {
      const s = state
      const samples: Order[] = []
      for (let month = 2; month <= 9; month++) {
        for (let day = 2; day <= 26; day += 4) {
          const product = s.products[(month + day) % s.products.length]
          const qty = 1 + (day % 3)
          const subtotal = Math.round(product.price * qty * 100) / 100
          const tax = Math.round(subtotal * s.settings.taxRate) / 100
          samples.push({
            id: `SAMPLE-2026-${month}-${day}`,
            sample: true,
            customerName: `Sample customer ${day}`,
            customerEmail: `sample-${day}@example.invalid`,
            shippingAddress: "Sample address",
            phone: "",
            items: [
              {
                productId: product.id,
                sku: `SAMPLE-${product.skuPrefix}`,
                name: product.name,
                size: product.sizes[0],
                color: product.colors[0],
                qty,
                unitPrice: product.price,
                image: product.image,
              },
            ],
            subtotal,
            tax,
            total: Math.round((subtotal + tax) * 100) / 100,
            paymentMethod: day % 2 ? "Cash" : "GCash",
            status: "Delivered",
            channel: day % 3 ? "POS" : "Online",
            createdAt: new Date(
              Date.UTC(2026, month - 1, day, 4),
            ).toISOString(),
          })
        }
      }
      const { error } = await supabase
        .from("orders")
        .upsert(samples.map(orderToRow), {
          onConflict: "id",
          ignoreDuplicates: true,
        })
      if (error) throw new Error(error.message)
      await refreshOrders()
    } catch (error) {
      setOrdersError(
        error instanceof Error ? error.message : "Sample import failed.",
      )
    } finally {
      orderMutation.current = false
      setOrdersSaving(false)
    }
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
    Promise.resolve(supabase.from("customers").insert({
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
      })).catch(() => {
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

  const pendingSale = useRef<{ id: string; signature: string } | null>(null)

  const placeOrder: StoreContextValue["placeOrder"] = async (input) => {
    if (orderMutation.current) return null
    orderMutation.current = true
    setOrdersSaving(true)
    setOrdersError("")
    try {
      const lines = input.items.map(item => ({ productId: item.productId, size: item.size, color: item.color, qty: item.qty }))
      const details = { customerName: input.customerName, customerEmail: input.customerEmail, shippingAddress: input.shippingAddress, phone: input.phone, paymentMethod: input.paymentMethod, channel: input.channel }
      const signature = JSON.stringify({ lines, details })
      if (!pendingSale.current) {
        try { pendingSale.current = JSON.parse(sessionStorage.getItem('krahila-pending-sale') || 'null') } catch { /* in-memory retry remains available */ }
      }
      if (pendingSale.current && pendingSale.current.signature !== signature) throw new Error("A previous sale is awaiting confirmation. Retry the same sale or check the order registry before changing its details.")
      pendingSale.current ||= { id: generateUuid(), signature }
      try { sessionStorage.setItem('krahila-pending-sale', JSON.stringify(pendingSale.current)) } catch { /* keep retry ID in memory */ }
      const { data, error } = await supabase.rpc('create_sales_order', {
        request_id: pendingSale.current.id, requested_items: lines, details,
      })
      if (error) {
        if (['22023','42501','P0001'].includes(error.code)) {
          pendingSale.current = null
          try { sessionStorage.removeItem('krahila-pending-sale') } catch { /* no durable mutation occurred */ }
        }
        throw new Error(error.message)
      }
      const saved = Array.isArray(data) ? data[0] : data
      if (!saved?.id) throw new Error("Supabase did not confirm the order. Retry the same sale.")
      const order = orderFromRow(saved)
      const total = order.total
      pendingSale.current = null
      try { sessionStorage.removeItem('krahila-pending-sale') } catch { /* confirmed */ }
      let sharedCatalog: Awaited<ReturnType<typeof loadCatalog>> | null = null
      try { sharedCatalog = await loadCatalog() } catch { setCatalogError('Order saved. Refresh the catalog to see confirmed stock.') }
      ordersRequest.current++
      setOrdersLoading(false)

      setState((s) => {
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
          orders: [order, ...s.orders.filter(item => item.id !== order.id)],
          ...(sharedCatalog || {}),
          customers: nextCustomers,
          cart: input.channel === "Online" ? [] : s.cart,
        }
      })

      return order
    } catch (error) {
      setOrdersError(
        error instanceof Error ? error.message : "Unable to save order.",
      )
      return null
    } finally {
      orderMutation.current = false
      setOrdersSaving(false)
    }
  }

  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (orderMutation.current) return false
    orderMutation.current = true
    setOrdersSaving(true)
    setOrdersError("")
    try {
      const { data, error } = await supabase.rpc('set_sales_order_status', { order_id: orderId, new_status: status })
      if (error) throw new Error(error.message)
      const saved = Array.isArray(data) ? data[0] : data
      if (!saved?.id) throw new Error("Supabase did not confirm the update.")
      let sharedCatalog: Awaited<ReturnType<typeof loadCatalog>> | null = null
      try { sharedCatalog = await loadCatalog() } catch { setCatalogError('Order status saved. Refresh the catalog to see confirmed stock.') }
      ordersRequest.current++
      setOrdersLoading(false)
      setState((s) => ({
        ...s,
        orders: s.orders.map((order) => order.id === orderId ? orderFromRow(saved) : order),
        ...(sharedCatalog || {}),
      }))
      return true
    } catch (error) {
      setOrdersError(
        error instanceof Error ? error.message : "Unable to update order.",
      )
      return false
    } finally {
      orderMutation.current = false
      setOrdersSaving(false)
    }
  }

  const addProduct = async (
    product: Omit<Product, "id">,
    initialQty: number,
    warehouse: string,
  ) => {
    if (
      !product.name.trim() ||
      !product.sizes.length ||
      !product.colors.length ||
      !Number.isFinite(product.price) ||
      product.price < 0 ||
      !Number.isSafeInteger(initialQty) ||
      initialQty < 0
    ) {
      throw new Error("Enter valid product details and stock quantities.")
    }
    const id = `prod-${generateUuid()}`
    const newProduct: Product = { ...product, id }
    const newInventory = product.sizes.flatMap((size, sizeIndex) =>
      product.colors.map((color, colorIndex) => ({
        sku: `${product.skuPrefix}-${id.slice(-8)}-${sizeIndex + 1}-${colorIndex + 1}`,
        productId: id,
        productName: product.name,
        size,
        color,
        warehouse,
        qty: initialQty,
        reorderLevel: 15,
        image: product.image,
      })),
    )
    await saveProduct(newProduct, newInventory)
    setState((current) => ({
      ...current,
      products: [
        newProduct,
        ...current.products.filter((item) => item.id !== id),
      ],
      inventory: [
        ...newInventory,
        ...current.inventory.filter((item) => item.productId !== id),
      ],
    }))
    return id
  }

  const updateProduct: StoreContextValue["updateProduct"] = async (
    id,
    patch,
    stockChanges,
  ) => {
    if (
      !patch.name.trim() ||
      !patch.category.trim() ||
      !Number.isFinite(patch.price) ||
      patch.price < 0
    )
      return
    const updated = {
      ...patch,
      name: patch.name.trim(),
      category: patch.category.trim(),
    }
    const nextState = ((s: PersistedState) => {
      const product = s.products.find((item) => item.id === id)
      if (
        !product ||
        stockChanges.some(
          (change) =>
            !Number.isSafeInteger(change.qty) ||
            change.qty < 0 ||
            !change.warehouse.trim() ||
            !product.sizes.includes(change.size) ||
            !product.colors.includes(change.color),
        )
      )
        return s
      let inventory = s.inventory.map((item) =>
        item.productId === id ? { ...item, productName: updated.name } : item,
      )
      for (const change of stockChanges) {
        const matches = (item: InventoryItem) =>
          item.productId === id &&
          item.size === change.size &&
          item.color === change.color &&
          item.warehouse === change.warehouse
        const first = inventory.findIndex(matches)
        if (first === -1) {
          inventory.push({
            sku: `${product.skuPrefix}-${generateUuid()}`,
            productId: id,
            productName: updated.name,
            size: change.size,
            color: change.color,
            warehouse: change.warehouse,
            qty: change.qty,
            reorderLevel: 15,
            image: product.image,
          })
        } else {
          inventory = inventory.map((item, index) =>
            matches(item)
              ? { ...item, qty: index === first ? change.qty : 0 }
              : item,
          )
        }
      }
      return {
        ...s,
        products: s.products.map((item) =>
          item.id === id ? { ...item, ...updated } : item,
        ),
        inventory,
        cart: s.cart.map((item) =>
          item.productId === id
            ? { ...item, name: updated.name, unitPrice: updated.price }
            : item,
        ),
      }
    })(state)
    const product = nextState.products.find((item) => item.id === id)
    if (!product || nextState === state)
      throw new Error("Enter valid product details.")
    await saveProduct(
      product,
      nextState.inventory.filter((item) => item.productId === id && stockChanges.some(change => change.size === item.size && change.color === item.color && change.warehouse === item.warehouse)),
    )
    setState((current) => ({
      ...current,
      products: current.products.map((item) =>
        item.id === id ? product : item,
      ),
      inventory: [
        ...current.inventory.filter((item) => item.productId !== id),
        ...nextState.inventory.filter((item) => item.productId === id),
      ],
      cart: nextState.cart,
    }))
  }

  const deleteProduct = async (id: string) => {
    const skus = new Set(
      state.inventory
        .filter((item) => item.productId === id)
        .map((item) => item.sku),
    )
    if (
      state.purchases.some(
        (purchase) => skus.has(purchase.sku) && !purchase.receivedAt,
      )
    )
      return false
    await removeProduct(id)
    setState((s) => ({
      ...s,
      products: s.products.filter((product) => product.id !== id),
      inventory: s.inventory.filter((item) => item.productId !== id),
      cart: s.cart.filter((item) => item.productId !== id),
    }))
    return true
  }

  const restockInventory = async (
    sku: string,
    addQty: number,
    adjustmentId: string,
  ) => {
    await adjustSharedStock(sku, addQty, adjustmentId)
    try {
      const catalog = await loadCatalog()
      setState((current) => ({ ...current, ...catalog }))
    } catch {
      throw new Error(
        "Stock change was saved in Supabase. Refresh the catalog before making another adjustment.",
      )
    }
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
    return state.inventory
      .filter(
        (item) =>
          item.productId === productId &&
          item.size === size &&
          item.color === color,
      )
      .reduce((sum, item) => sum + item.qty, 0)
  }

  const getProductTotalStock = (productId: string): number => {
    return state.inventory
      .filter((item) => item.productId === productId)
      .reduce((sum, item) => sum + item.qty, 0)
  }

  const resetLocalPreferences = () => {
    setState((s) => ({ ...s, settings: { ...initialSettings } }))
  }

  return (
    <>
      {catalogError && (
        <p role="alert">{catalogError}. Retry by refreshing the page.</p>
      )}
      <StoreContext.Provider
        value={{
          ...state,
          catalogLoading,
          catalogError,
          categoriesError,
          addCategory,
          refreshPurchasing,
          purchasingLoading,
          purchasingSaving,
          purchasingError,
          saveSupplier,
          addPurchase,
          receivePurchase,
          importSampleTransactions,
          refreshOrders,
          ordersLoading,
          ordersSaving,
          ordersError,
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
          updateProduct,
          deleteProduct,
          toggleStaffActive,
          inviteStaff,
          addLocation,
          updateSettings,
          getVariantStock,
          getProductTotalStock,
          resetLocalPreferences,
        }}
      >
        {children}
      </StoreContext.Provider>
    </>
  )
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error("useStore must be used inside StoreProvider")
  return ctx
}
