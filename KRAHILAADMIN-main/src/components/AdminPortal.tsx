import { InventoryCards } from "./InventoryCards"
import { DailyItemValueChart } from "./DailyItemValueChart"
import { verifiedAdminAccess } from "../lib/admin-access"
import {
  AdminMfaChallenge,
  AdminPasswordReset,
  AdminSecurity,
} from "./AdminSecurity"
import { Reports } from "./Reports"
import {
  chartPeriod,
  dailyCategoryTrend,
  filterReportOrders,
  orderDay,
} from "../lib/analytics"
import { downloadOrderDocuments } from "../lib/order-documents"
import { DetailDrawer } from "./DetailDrawer"
import { AdminProfile } from "./AdminProfile"
import type { User } from "@supabase/supabase-js"
import { AdminLoading } from "./AdminLoading"
import { ProductGallery } from "./ProductGallery"
import { AddProductModal } from "./AddProductModal"
import { ProductEditor } from "./ProductEditor"
import { Suppliers, Transactions } from "./Operations"
import { FormEvent, useCallback, useEffect, useRef, useState } from "react"
import { supabase } from "../lib/supabase"
import {
  ASSETS_BASE,
  formatMoney,
  getStockStatus,
  getImageUrl,
  useStore,
} from "../store"
import { AdminPage, Order, OrderItem, OrderStatus } from "../types"
import { Bar, Card, Field, Kpi, OrderTable, Pair, Pill, Toggle } from "./ui"

const nav: {
  page: AdminPage
  icon: string
}[] = [
  { page: "Dashboard", icon: "6c0c0.svg" },
  { page: "Products", icon: "227e3.svg" },
  { page: "Inventory", icon: "f14a9.svg" },
  { page: "Customers", icon: "191e9.svg" },
  { page: "Transactions", icon: "c1343.svg" },
  { page: "Suppliers", icon: "f14a9.svg" },
  { page: "Sales", icon: "c1343.svg" },
  { page: "Reports", icon: "abd99.svg" },
  { page: "Settings", icon: "432a1.svg" },
  { page: "Staff", icon: "16da1.svg" },
]

const titles: Record<AdminPage, string> = {
  Dashboard: "Overview Dashboard",
  Products: "Product Catalog",
  Inventory: "Inventory Management",
  Customers: "Customer Directory",
  Sales: "Sales & Order Operations",
  Reports: "Reports & Deep Analytics",
  Settings: "Apparel Enterprise Settings",
  Staff: "Staff Registry & Roles",
  Suppliers: "Supplier Dashboard",
  Transactions: "Transaction Records",
}

export function AdminPortal({
  notify,
  onSwitchToCustomer,
}: {
  notify: (msg: string) => void
  onSwitchToCustomer: () => void
}) {
  const {
    settings,
    inventory,
    orders,
    ordersError,
    ordersLoading,
    ordersSaving,
    catalogLoading,
  } = useStore()
  const [loggedIn, setLoggedIn] = useState(false)
  const [adminUser, setAdminUser] = useState<User | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [factorId, setFactorId] = useState<string | null>(null)
  const [recovering, setRecovering] = useState(
    () =>
      new URLSearchParams(window.location.hash.slice(1)).get("type") ===
      "recovery",
  )
  const [sessionError, setSessionError] = useState("")
  const sessionRequest = useRef(0)
  const refreshSession = useCallback(async () => {
    const request = ++sessionRequest.current
    try {
      const access = await verifiedAdminAccess(supabase)
      if (request === sessionRequest.current) {
        setAdminUser(access.user)
        setFactorId(access.factorId)
        setLoggedIn(Boolean(access.user) && !access.factorId)
        setSessionError("")
      }
      return access
    } catch (error) {
      if (request === sessionRequest.current) {
        setLoggedIn(false)
        setAdminUser(null)
        setFactorId(null)
        setSessionError(
          error instanceof Error
            ? error.message
            : "Unable to verify the admin session.",
        )
      }
      throw error
    } finally {
      if (request === sessionRequest.current) setCheckingSession(false)
    }
  }, [])
  useEffect(() => {
    let mounted = true
    void refreshSession().catch(() => {})
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true)
      setTimeout(() => {
        if (mounted) void refreshSession().catch(() => {})
      }, 0)
    })
    return () => {
      mounted = false
      sessionRequest.current++
      data.subscription.unsubscribe()
    }
  }, [refreshSession])

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) throw error
    const access = await refreshSession()
    if (!access.user) {
      await supabase.auth.signOut()
      throw new Error("This account does not have administrator permission.")
    }
  }

  async function signOut() {
    const result = await supabase.auth.signOut()
    if (result.error) throw result.error
    await refreshSession()
  }

  const role = "Admin"
  const [page, setPage] = useState<AdminPage>("Dashboard")
  const [search, setSearch] = useState("")
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const lowStockCount = inventory.filter(
    (item) => item.qty <= item.reorderLevel,
  ).length
  const pendingOrdersCount = orders.filter((o) => o.status === "Pending").length

  if (checkingSession) return <AdminLoading />
  if (recovering)
    return (
      <AdminPasswordReset
        onCancel={async () => {
          await signOut()
          setRecovering(false)
          window.history.replaceState(
            null,
            "",
            window.location.pathname + window.location.search,
          )
        }}
        onDone={async () => {
          await signOut()
          setRecovering(false)
          window.history.replaceState(
            null,
            "",
            window.location.pathname + window.location.search,
          )
          notify("Password updated. Sign in with your new password.")
        }}
      />
    )
  if (factorId)
    return (
      <AdminMfaChallenge
        factorId={factorId}
        onVerified={async () => {
          await refreshSession()
        }}
        onCancel={signOut}
      />
    )
  if (loggedIn && catalogLoading) return <AdminLoading dashboard />

  if (!loggedIn) {
    return (
      <AdminLogin
        externalError={sessionError}
        onLogin={signIn}
        onSwitchToCustomer={onSwitchToCustomer}
        notify={notify}
      />
    )
  }

  return (
    <div className="min-h-dvh bg-[#f5f5f4] text-[#111]">
      <Sidebar
        page={page}
        role={role}
        brandName={settings.brandName}
        profileName={
          adminUser?.user_metadata?.full_name || adminUser?.email || "Admin"
        }
        profileImage={getImageUrl(
          adminUser?.user_metadata?.avatar_url || "6ab10.png",
        )}
        setPage={(next) => {
          setPage(next)
          setSearch("")
        }}
        onSwitchToCustomer={onSwitchToCustomer}
      />
      <main
        className={`min-h-dvh md:ml-[184px] ${
          page === "Sales"
            ? "xl:flex xl:h-dvh xl:min-h-0 xl:flex-col xl:overflow-hidden"
            : ""
        }`}
      >
        <header className="sticky top-0 z-20 flex h-[51px] shrink-0 items-center justify-between border-b border-[#e2e2df] bg-white px-4 md:px-6">
          <div className="flex items-center gap-3">
            <h1 className="text-[18px] font-bold">{titles[page]}</h1>
            <span className="hidden rounded-full bg-[#e8f4ec] px-2 py-0.5 text-[9px] font-semibold text-[#006b47] sm:inline-block">
              {role}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <label className="hidden h-[26px] w-[228px] items-center gap-2 rounded-md border border-[#e2e2df] px-2.5 sm:flex">
              <img
                src={`${ASSETS_BASE}/39b41.svg`}
                className="size-3.5"
                alt=""
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-[10px] outline-none"
                placeholder="Search catalog, orders, SKUs..."
              />
            </label>
            <button
              type="button"
              onClick={onSwitchToCustomer}
              className="secondary hidden text-[10px] font-medium sm:inline-flex"
            >
              View Customer Store
            </button>
            <button
              type="button"
              className="relative grid size-8 place-items-center rounded-full bg-[#f5f5f4]"
              onClick={() => {
                setNotificationsOpen(!notificationsOpen)
                setProfileOpen(false)
              }}
              aria-label="Notifications"
            >
              <img src={`${ASSETS_BASE}/882b3.svg`} className="size-4" alt="" />
              {(lowStockCount > 0 || pendingOrdersCount > 0) && (
                <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-[#006b47]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setProfileOpen(!profileOpen)
                setNotificationsOpen(false)
              }}
              aria-label="Open profile"
            >
              <img
                src={getImageUrl(
                  adminUser?.user_metadata?.avatar_url || "6ab10.png",
                )}
                className="size-7 rounded-full object-cover"
                alt={adminUser?.user_metadata?.full_name || "Admin profile"}
              />
            </button>
          </div>
          {notificationsOpen && (
            <div className="absolute right-14 top-12 z-40 w-64 rounded-xl border border-[#e2e2df] bg-white p-3 text-xs shadow-xl">
              <b>Notifications</b>
              <p className="mt-2 border-t border-[#e2e2df] pt-2">
                {lowStockCount} inventory SKU{lowStockCount === 1 ? "" : "s"}{" "}
                below reorder level.
              </p>
              <p className="mt-2">
                {pendingOrdersCount} pending online order
                {pendingOrdersCount === 1 ? "" : "s"} awaiting fulfillment.
              </p>
            </div>
          )}
          {profileOpen && (
            <div className="absolute right-4 top-12 z-40 w-48 rounded-xl border border-[#e2e2df] bg-white p-2 text-xs shadow-xl">
              <div className="px-2 py-2">
                <b>
                  {adminUser?.user_metadata?.full_name ||
                    adminUser?.email ||
                    "Admin"}
                </b>
                <p className="break-all text-[#888880]">{adminUser?.email}</p>
              </div>
              <button
                type="button"
                className="w-full rounded-md px-2 py-2 text-left hover:bg-[#f4f4f3]"
                onClick={() => {
                  setPage("Settings")
                  setProfileOpen(false)
                }}
              >
                Account settings
              </button>
              <button
                type="button"
                className="w-full rounded-md px-2 py-2 text-left hover:bg-[#f4f4f3]"
                onClick={onSwitchToCustomer}
              >
                Switch to Customer Store
              </button>
              <button
                type="button"
                className="w-full rounded-md px-2 py-2 text-left text-red-600 hover:bg-red-50"
                onClick={() => {
                  void supabase.auth.signOut()
                  setLoggedIn(false)
                }}
              >
                Sign out
              </button>
            </div>
          )}
        </header>

        {/* Mobile navigation strip */}
        <div className="flex gap-1 overflow-x-auto border-b border-[#e2e2df] bg-white px-3 py-2 md:hidden">
          {nav.map((item) => (
            <button
              key={item.page}
              type="button"
              onClick={() => setPage(item.page)}
              className={`shrink-0 rounded-md px-2.5 py-1.5 text-[10px] ${
                page === item.page
                  ? "bg-[#111] font-semibold text-white"
                  : "bg-[#f5f5f4] text-[#444]"
              }`}
            >
              {item.page}
            </button>
          ))}
        </div>

        <div
          className={`p-4 md:p-6 ${
            page === "Sales"
              ? "xl:flex xl:min-h-0 xl:flex-1 xl:flex-col xl:overflow-hidden"
              : ""
          }`}
        >
          {ordersError && (
            <p role="alert" className="card mb-4 shrink-0 text-red-700">
              Supabase transactions · {ordersError}
            </p>
          )}
          {(ordersLoading || ordersSaving) && (
            <p
              role="status"
              className={`mb-3 text-xs ${page === "Sales" ? "xl:sr-only" : ""}`}
            >
              Syncing transactions with Supabase…
            </p>
          )}
          {page === "Dashboard" && (
            <Dashboard search={search} setPage={setPage} />
          )}
          {page === "Suppliers" && <Suppliers search={search} />}
          {page === "Transactions" && <Transactions search={search} />}
          {page === "Products" && <Products search={search} notify={notify} />}
          {page === "Inventory" && (
            <Inventory
              search={search}
              notify={notify}
              onPurchase={() => setPage("Suppliers")}
            />
          )}
          {page === "Customers" && <Customers search={search} />}
          {page === "Sales" && <Sales search={search} notify={notify} />}
          {page === "Reports" && <Reports notify={notify} />}
          {page === "Settings" && (
            <div className="space-y-4">
              {adminUser && (
                <AdminProfile
                  key={adminUser.id}
                  user={adminUser}
                  onSaved={setAdminUser}
                />
              )}
              <AdminSecurity />
              <Settings notify={notify} />
            </div>
          )}
          {page === "Staff" && <Staff search={search} notify={notify} />}
        </div>
      </main>
    </div>
  )
}

function AdminLogin({
  externalError,
  onLogin,
  onSwitchToCustomer,
  notify,
}: {
  externalError: string
  onLogin: (email: string, password: string) => Promise<void>
  onSwitchToCustomer: () => void
  notify: (s: string) => void
}) {
  const [show, setShow] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")

  const [signingIn, setSigningIn] = useState(false)
  const [loginError, setLoginError] = useState("")
  const [recoveryMessage, setRecoveryMessage] = useState("")
  const [sendingRecovery, setSendingRecovery] = useState(false)

  async function recover() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLoginError("Enter your account email address first.")
      return
    }
    if (sendingRecovery || signingIn) return
    setSendingRecovery(true)
    setLoginError("")
    setRecoveryMessage("")
    try {
      const result = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + window.location.pathname,
      })
      if (result.error) throw result.error
      setRecoveryMessage(
        "If this email has an account, check its inbox for a password reset link.",
      )
    } catch (error) {
      setLoginError(
        error instanceof Error
          ? error.message
          : "Unable to request a reset link.",
      )
    } finally {
      setSendingRecovery(false)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      return notify("Enter your email address and password.")
    }
    if (signingIn) return
    setSigningIn(true)
    setLoginError("")
    try {
      await onLogin(email, password)
    } catch (error) {
      setLoginError(
        error instanceof Error ? error.message : "Unable to sign in.",
      )
    } finally {
      setSigningIn(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-[linear-gradient(90deg,#f4f4f3,#e0e2df)] p-5">
      <form
        onSubmit={submit}
        className="w-full max-w-[480px] rounded-3xl border border-[#e2e2df] bg-white p-8 shadow-[0_16px_16px_rgba(17,17,17,.03)] sm:p-12"
      >
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-xl bg-[#111] text-[22px] font-bold text-white">
            K
          </div>
          <h1 className="text-2xl font-bold">KRAHILA CLOTHING LINE</h1>
          <p className="mt-1 text-sm text-[#555552]">
            Apparel Enterprise Admin Portal
          </p>
        </div>
        <p className="mb-4 text-sm text-[#555]">
          Administrator access is assigned to your account.
        </p>
        <Field label="Email Address">
          <input
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
          />
        </Field>
        <div className="mb-4">
          <div className="mb-1.5 flex justify-between text-[10px] font-medium text-[#555552]">
            <label htmlFor="admin-password">Password</label>
            <button
              type="button"
              className="text-[#3c3b6e] underline"
              disabled={sendingRecovery || signingIn}
              onClick={() => void recover()}
            >
              Forgot Password?
            </button>
          </div>
          <div className="relative">
            <input
              id="admin-password"
              className="input pr-10"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              type={show ? "text" : "password"}
              autoComplete="current-password"
            />
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2"
              onClick={() => setShow(!show)}
            >
              <img src={`${ASSETS_BASE}/663fd.svg`} className="size-4" alt="" />
            </button>
          </div>
        </div>
        <p className="mb-4 text-[11px] text-[#777]">
          Enrolled authenticators require a verification code after your
          password.
        </p>
        {recoveryMessage && (
          <p role="status" className="mb-4 text-sm text-[#006b47]">
            {recoveryMessage}
          </p>
        )}
        {externalError && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {externalError}
          </p>
        )}
        {loginError && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {loginError}
          </p>
        )}
        <button
          className="primary w-full py-3.5 text-xs"
          type="submit"
          disabled={signingIn || sendingRecovery}
        >
          {signingIn ? "Signing in…" : "Sign In to Admin Dashboard"}
        </button>
        <div className="mt-4 border-t border-[#e2e2df] pt-4 text-center">
          <button
            type="button"
            onClick={onSwitchToCustomer}
            className="text-xs font-medium text-[#006b47] hover:underline"
          >
            Looking to shop? Go to Customer Storefront →
          </button>
        </div>
      </form>
    </div>
  )
}

function Sidebar({
  page,
  role,
  brandName,
  profileName,
  profileImage,
  setPage,
  onSwitchToCustomer,
}: {
  page: AdminPage
  role: string
  brandName: string
  profileName: string
  profileImage: string
  setPage: (p: AdminPage) => void
  onSwitchToCustomer: () => void
}) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[184px] flex-col border-r border-[#e2e2df] bg-white md:flex">
      <div className="flex items-center gap-2 px-4 py-4">
        <div className="grid size-5 place-items-center rounded-[3px] bg-[#111] text-[10px] font-bold text-white">
          K
        </div>
        <div className="text-[12px] font-bold leading-[14px]">{brandName}</div>
      </div>
      <nav className="flex-1 px-4">
        {nav.map((item) => (
          <button
            type="button"
            key={item.page}
            onClick={() => setPage(item.page)}
            className={`relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[11px] ${
              page === item.page ? "bg-[#f2f2f1] font-semibold" : "text-[#444]"
            }`}
          >
            <img
              src={`${ASSETS_BASE}/${item.icon}`}
              className="size-4"
              alt=""
            />
            {item.page}
            {page === item.page && (
              <span className="absolute right-2 h-3 w-[3px] rounded bg-[#00704a]" />
            )}
          </button>
        ))}
      </nav>
      <div className="px-4 pb-2">
        <button
          type="button"
          onClick={onSwitchToCustomer}
          className="secondary w-full text-center text-[10px] font-medium"
        >
          Customer Storefront ↗
        </button>
      </div>
      <div className="m-4 mt-2 flex items-center gap-2 border-t border-[#e2e2df] pt-3">
        <img
          src={profileImage}
          className="size-6 rounded-full object-cover"
          alt=""
        />
        <div className="min-w-0 text-[9px]">
          <b className="block truncate text-[10px]">{profileName}</b>
          <span className="text-[#777]">{role}</span>
        </div>
      </div>
    </aside>
  )
}

function Dashboard({
  search,
  setPage,
}: {
  search: string
  setPage: (p: AdminPage) => void
}) {
  const { orders, inventory, products, settings } = useStore()
  const operationalOrders = filterReportOrders(orders)
  const [summaryYear, setSummaryYear] = useState("")
  const [summaryMonth, setSummaryMonth] = useState("")
  const summaryOrders = operationalOrders.filter(
    (order) =>
      !summaryYear ||
      orderDay(order.createdAt)!.startsWith(
        summaryYear + (summaryMonth ? `-${summaryMonth}` : ""),
      ),
  )
  const summaryActiveOrders = summaryOrders.filter(
    (order) => order.status !== "Voided",
  )
  const activeOrders = operationalOrders.filter((o) => o.status !== "Voided")
  const totalRevenue = summaryActiveOrders.reduce((sum, o) => sum + o.total, 0)
  const totalUnits = summaryActiveOrders.reduce(
    (sum, o) => sum + o.items.reduce((s, it) => s + it.qty, 0),
    0,
  )
  const today = new Date().toISOString().slice(0, 10)
  const [chartYear, setChartYear] = useState("")
  const [chartMonth, setChartMonth] = useState("")
  const period = chartPeriod(today, chartYear, chartMonth)
  const years = [
    ...new Set([
      today.slice(0, 4),
      ...operationalOrders.map((order) =>
        orderDay(order.createdAt)!.slice(0, 4),
      ),
    ]),
  ]
    .sort()
    .reverse()
  const recentOrders = filterReportOrders(activeOrders, period)
  const avgDailyRevenue =
    recentOrders.reduce(
      (sum, order) =>
        sum +
        order.items.reduce(
          (value, item) => value + item.qty * item.unitPrice,
          0,
        ),
      0,
    ) / period.days
  const lowStockCount = inventory.filter((i) => i.qty <= i.reorderLevel).length

  const categoryMap = new Map(products.map((p) => [p.id, p.category]))
  const categoryColors: Record<string, string> = {
    Outerwear: "#006b47",
    Denim: "#3c3b6e",
    Tops: "#d96900",
    Activewear: "#888880",
    Accessories: "#6b7280",
  }
  const categoryTotals: Record<string, number> = {
    Outerwear: 0,
    Denim: 0,
    Tops: 0,
    Activewear: 0,
  }
  for (const order of activeOrders) {
    for (const item of order.items) {
      const cat = categoryMap.get(item.productId) || "Uncategorized / archived"
      categoryTotals[cat] =
        (categoryTotals[cat] || 0) + item.qty * item.unitPrice
    }
  }
  const totalCatRev = Object.values(categoryTotals).reduce((a, b) => a + b, 0)
  const categoryStats = Object.entries(categoryTotals)
    .map(([name, rev]) => ({
      name,
      rev,
      pct: totalCatRev > 0 ? Math.round((rev / totalCatRev) * 100) : 0,
    }))
    .sort((a, b) => b.rev - a.rev)
    .slice(0, 4)
    .map((category, index) => ({
      ...category,
      color:
        categoryColors[category.name] ||
        ["#7c3f65", "#007c91", "#a84632", "#526334"][index],
    }))

  const buckets = dailyCategoryTrend(
    recentOrders,
    products,
    period.through,
    period.days,
  )
  const chartTotals: Record<string, number> = Object.fromEntries(
    categoryStats.map((category) => [category.name, 0]),
  )
  for (const bucket of buckets)
    for (const [name, value] of Object.entries(bucket.values))
      chartTotals[name] = (chartTotals[name] || 0) + value
  const chartCategories = Object.entries(chartTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name], index) => ({
      name,
      color:
        categoryStats.find((category) => category.name === name)?.color ||
        categoryColors[name] ||
        ["#7c3f65", "#007c91", "#a84632", "#526334"][index],
    }))
  const donutRadius = 26
  const donutCircumference = 2 * Math.PI * donutRadius
  let donutOffset = 0
  const donutSegments = categoryStats.slice(0, 3).map((cat) => {
    const dash = (cat.pct / 100) * donutCircumference
    const seg = { ...cat, dash, offset: donutOffset }
    donutOffset += dash
    return seg
  })

  const filteredOrders = operationalOrders.filter((o) =>
    `${o.id} ${o.customerName} ${o.status} ${o.items.map((i) => i.name).join(" ")}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-end gap-3"
        role="group"
        aria-label="Dashboard summary filters"
      >
        <label className="text-xs">
          Year
          <select
            aria-label="Summary year"
            className="input mt-1 min-w-[140px]"
            value={summaryYear}
            onChange={(event) => {
              setSummaryYear(event.target.value)
              setSummaryMonth("")
            }}
          >
            <option value="">All years</option>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          Month
          <select
            aria-label="Summary month"
            className="input mt-1 min-w-[140px] disabled:opacity-50"
            disabled={!summaryYear}
            value={summaryMonth}
            onChange={(event) => setSummaryMonth(event.target.value)}
          >
            <option value="">All months</option>
            {Array.from({ length: 12 }, (_, index) => (
              <option key={index} value={String(index + 1).padStart(2, "0")}>
                {new Intl.DateTimeFormat("en", {
                  month: "long",
                  timeZone: "UTC",
                }).format(new Date(Date.UTC(2000, index, 1)))}
              </option>
            ))}
          </select>
        </label>
        <span className="pb-2 text-xs text-[#666]">
          Order summaries use UTC dates. Low-stock warnings show current
          inventory.
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="NON-VOID ORDER VALUE"
          value={formatMoney(totalRevenue, settings.currencySymbol).replace(
            ".00",
            "",
          )}
          tag="Payment unverified"
          chart="a9ad3.svg"
        />
        <Kpi
          label="ORDERED UNITS"
          value={totalUnits.toLocaleString()}
          tag="Excludes voids"
          chart="c8424.svg"
        />
        <Kpi
          label={summaryYear ? "ORDERS IN PERIOD" : "LIVE ORDERS"}
          value={String(summaryOrders.length)}
          tag="Synced"
          chart="9b11b.svg"
        />
        <button
          type="button"
          className="card text-left"
          onClick={() => setPage("Inventory")}
        >
          <Kpi
            label="LOW STOCK WARNINGS"
            value={String(lowStockCount)}
            tag={lowStockCount > 0 ? "Alert" : "Healthy"}
            chart="3db59.svg"
            danger={lowStockCount > 0}
            bare
          />
        </button>
      </div>
      <div className="grid gap-3 xl:grid-cols-[1.65fr_1fr]">
        <Card className="min-h-[214px] flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="text-[13px]">
                Daily Item Value ({period.label}, UTC)
              </b>
              <span className="text-[11px] text-[#666]">
                AVG{" "}
                {formatMoney(avgDailyRevenue, settings.currencySymbol).replace(
                  ".00",
                  "",
                )}{" "}
                / DAY
              </span>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-[11px] text-[#555]">
              Year
              <select
                aria-label="Chart year"
                className="input mt-1 min-w-[140px]"
                value={chartYear}
                onChange={(event) => {
                  setChartYear(event.target.value)
                  setChartMonth("")
                }}
              >
                <option value="">Last 30 days</option>
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] text-[#555]">
              Month
              <select
                aria-label="Chart month"
                className="input mt-1 min-w-[140px] disabled:opacity-50"
                disabled={!chartYear}
                value={chartMonth}
                onChange={(event) => setChartMonth(event.target.value)}
              >
                <option value="">All months</option>
                {Array.from({ length: 12 }, (_, index) => (
                  <option
                    key={index}
                    value={String(index + 1).padStart(2, "0")}
                  >
                    {new Intl.DateTimeFormat("en", {
                      month: "long",
                      timeZone: "UTC",
                    }).format(new Date(Date.UTC(2000, index, 1)))}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!recentOrders.length && (
            <p className="mt-2 text-[11px] text-[#777]">
              No item sales in this period.
            </p>
          )}
          <DailyItemValueChart
            key={`${chartYear}-${chartMonth}`}
            days={buckets}
            categories={chartCategories}
            currencySymbol={settings.currencySymbol}
          />
        </Card>
        <div className="grid gap-3">
          <Card>
            <p className="mb-2 text-[10px] text-[#555]">
              APPAREL CATEGORY ITEM VALUE
            </p>
            {categoryStats.map((cat) => (
              <Bar
                key={cat.name}
                label={cat.name}
                value={cat.pct}
                color={cat.color}
              />
            ))}
          </Card>
          <Card className="flex items-center gap-4">
            <svg
              viewBox="0 0 72 72"
              className="size-[72px] shrink-0"
              role="img"
              aria-label="Item value breakdown"
            >
              <circle
                cx="36"
                cy="36"
                r={donutRadius}
                fill="none"
                stroke="#ecece8"
                strokeWidth="12"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.name}
                  cx="36"
                  cy="36"
                  r={donutRadius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeDasharray={`${seg.dash} ${donutCircumference}`}
                  strokeDashoffset={-seg.offset}
                  transform="rotate(-90 36 36)"
                />
              ))}
            </svg>
            <div className="text-[9px]">
              <p className="mb-2 text-[#555]">ITEM VALUE BREAKDOWN</p>
              {donutSegments.map((seg) => (
                <p key={seg.name}>
                  <i
                    className="mr-1 inline-block size-2"
                    style={{ backgroundColor: seg.color }}
                  />
                  {seg.name} ({seg.pct}%)
                </p>
              ))}
            </div>
          </Card>
        </div>
      </div>
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold">
            Recent Operational Orders
          </h2>
          <button
            type="button"
            onClick={() => setPage("Sales")}
            className="text-[10px] font-semibold text-[#006b47] hover:underline"
          >
            Manage in Sales →
          </button>
        </div>
        <OrderTable
          orders={filteredOrders}
          currencySymbol={settings.currencySymbol}
          onSelect={() => setPage("Sales")}
        />
      </Card>
    </div>
  )
}

function Products({
  search,
  notify,
}: {
  search: string
  notify: (s: string) => void
}) {
  const {
    products,
    inventory,
    settings,
    categories,
    categoriesError,
    addCategory,
    addProduct,
    updateProduct,
    deleteProduct,
    locations,
    getProductTotalStock,
  } = useStore()
  const [categorySaving, setCategorySaving] = useState(false)
  const [categoryMessage, setCategoryMessage] = useState("")
  const [category, setCategory] = useState("All")
  const [size, setSize] = useState("All")
  const [selectedId, setSelectedId] = useState<string | null>(
    products[0]?.id || null,
  )
  const [color, setColor] = useState("All")
  const [priceLimit, setPriceLimit] = useState<number | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const palette = [
    { name: "Black", hex: "#111111", terms: ["black", "charcoal", "espresso"] },
    {
      name: "White",
      hex: "#f8f8f6",
      terms: ["white", "chalk", "ivory", "cream"],
    },
    {
      name: "Blue",
      hex: "#3c3b6e",
      terms: ["blue", "indigo", "slate", "gray", "navy"],
    },
    { name: "Green", hex: "#006b47", terms: ["green", "emerald", "sage"] },
    {
      name: "Tan",
      hex: "#db7800",
      terms: ["tan", "camel", "chestnut", "suede", "orange"],
    },
  ]
  const selectedColor = palette.find((item) => item.name === color)
  const maximumPrice = Math.max(
    2000,
    ...products.map((product) => Math.ceil(product.price)),
  )
  const minimumPrice = Math.min(
    100,
    ...products.map((product) => Math.floor(product.price)),
  )
  const effectivePriceLimit = Math.min(priceLimit ?? maximumPrice, maximumPrice)
  const [adding, setAdding] = useState(false)

  const visible = products.filter(
    (p) =>
      (category === "All" || p.category === category) &&
      (size === "All" || p.sizes.includes(size)) &&
      (!selectedColor ||
        p.colorHex === selectedColor.hex ||
        p.colors.some((variant) =>
          selectedColor.terms.some((term) =>
            variant.toLowerCase().includes(term),
          ),
        )) &&
      p.price <= effectivePriceLimit &&
      `${p.name} ${p.skuPrefix}`.toLowerCase().includes(search.toLowerCase()),
  )
  const activeProduct =
    selectedId === null
      ? undefined
      : visible.find((product) => product.id === selectedId) || visible[0]

  return (
    <div className="grid gap-4 lg:grid-cols-[170px_1fr]">
      <aside className="space-y-5 text-[10px]">
        <div>
          <p className="label">CATEGORY</p>
          <select
            className="input mb-2"
            aria-label="Product category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="All">All Categories</option>
            {[
              ...new Set([...categories, ...products.map((p) => p.category)]),
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {categoriesError && (
            <p role="alert" className="mb-2 text-red-700">
              {categoriesError}
            </p>
          )}
          {categoryMessage && (
            <p role="status" className="mb-2">
              {categoryMessage}
            </p>
          )}
          <form
            className="flex gap-1 mb-3"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              const name = String(
                new FormData(form).get("category") || "",
              ).trim()
              if (!name || categorySaving) return
              setCategorySaving(true)
              setCategoryMessage("")
              try {
                await addCategory(name)
                form.reset()
                setCategoryMessage("Category saved in Supabase.")
              } catch (error) {
                setCategoryMessage(
                  error instanceof Error
                    ? error.message
                    : "Unable to save category.",
                )
              } finally {
                setCategorySaving(false)
              }
            }}
          >
            <input
              className="input min-w-0"
              name="category"
              aria-label="New category"
              placeholder="New category"
              required
              maxLength={60}
            />
            <button disabled={categorySaving} className="secondary">
              Add
            </button>
          </form>
          <div className="flex flex-wrap gap-1">
            {[
              "All",
              ...new Set([...categories, ...products.map((p) => p.category)]),
            ].map((c) => (
              <button
                type="button"
                onClick={() => setCategory(c)}
                className={`chip ${category === c ? "active" : ""}`}
                key={c}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="label">AVAILABLE SIZES</p>
          {["All", "XS", "S", "M", "L", "XL"].map((s) => (
            <label className="mb-1.5 flex gap-2" key={s}>
              <input
                type="radio"
                name="admin-size"
                checked={size === s}
                onChange={() => setSize(s)}
              />
              {s}
            </label>
          ))}
        </div>
        <div>
          <p className="label">COLOR PALETTE</p>
          <div
            className="flex flex-wrap gap-1"
            role="group"
            aria-label="Color palette"
          >
            <button
              type="button"
              aria-label="All colors"
              aria-pressed={color === "All"}
              className={`grid size-6 place-items-center rounded-full border border-[#111] bg-white ${
                color === "All" ? "ring-2 ring-[#111] ring-offset-2" : ""
              }`}
              onClick={() => setColor("All")}
            >
              All
            </button>
            {palette.map((item) => (
              <button
                type="button"
                key={item.name}
                aria-label={`${item.name} colors`}
                title={item.name}
                aria-pressed={color === item.name}
                className={`size-6 rounded-full border border-[#111] ${
                  color === item.name ? "ring-2 ring-[#111] ring-offset-2" : ""
                }`}
                style={{ backgroundColor: item.hex }}
                onClick={() => setColor(item.name)}
              />
            ))}
          </div>
        </div>
        <div>
          <label className="label block" htmlFor="catalog-price">
            PRICE RANGE
          </label>
          <input
            id="catalog-price"
            className="w-full accent-[#006b47]"
            type="range"
            min={minimumPrice}
            max={maximumPrice}
            step="1"
            value={effectivePriceLimit}
            onChange={(event) => setPriceLimit(Number(event.target.value))}
          />
          <div className="mt-1 flex justify-between">
            <span>{formatMoney(minimumPrice, settings.currencySymbol)}</span>
            <span>
              Up to {formatMoney(effectivePriceLimit, settings.currencySymbol)}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setCategory("All")
            setSize("All")
            setColor("All")
            setPriceLimit(null)
          }}
        >
          Reset filters
        </button>
      </aside>
      <section>
        <div className="mb-4 flex items-center justify-between">
          <p className="text-xs">
            <b>{visible.length} Products</b>{" "}
            <span className="text-[#777]">showing {category}</span>
          </p>
          <button
            type="button"
            className="primary"
            onClick={() => setAdding(true)}
          >
            ＋ Add Product
          </button>
        </div>

        {adding && (
          <AddProductModal
            categories={[
              ...new Set([
                ...categories,
                ...products.map((product) => product.category),
              ]),
            ]}
            currencySymbol={settings.currencySymbol}
            onClose={() => setAdding(false)}
            onAdd={async (product, stock) => {
              const id = await addProduct(
                product,
                stock,
                locations[0]?.name || "Talisay Commercial Center (Unit 201)",
              )
              setCategory("All")
              setSize("All")
              setColor("All")
              setPriceLimit(null)
              setSelectedId(id)
              notify(`${product.name} added to the catalog.`)
            }}
          />
        )}

        <div className="grid gap-3 md:grid-cols-3">
          {visible.map((p) => {
            const totalStock = getProductTotalStock(p.id)
            const stockLabel =
              totalStock <= 0
                ? "Out of Stock"
                : totalStock < 20
                  ? "Low Stock"
                  : "In Stock"
            return (
              <button
                type="button"
                key={p.id}
                onClick={() => {
                  setSelectedId(p.id)
                  setEditingId(null)
                  setDeletingId(null)
                }}
                className={`card p-2 text-left ${
                  activeProduct?.id === p.id ? "ring-2 ring-[#006b47]" : ""
                }`}
              >
                <img
                  src={getImageUrl(p.image)}
                  className="h-[165px] w-full rounded-lg object-cover"
                  alt={p.name}
                />
                <p className="mt-2 text-[9px] uppercase text-[#888]">
                  {p.category}
                </p>
                <div className="flex justify-between gap-2 text-xs font-semibold">
                  <span className="truncate">{p.name}</span>
                  <span className="shrink-0 text-[9px] font-normal text-[#555]">
                    • {stockLabel}
                  </span>
                </div>
                <div className="mt-1 flex justify-between text-xs font-bold">
                  <span>{formatMoney(p.price, settings.currencySymbol)}</span>
                  <span className="text-[9px] font-normal text-[#888]">
                    {totalStock} units
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        {!visible.length && (
          <Card className="mt-4">
            <p>No products match these filters.</p>
          </Card>
        )}
        {activeProduct && (
          <Card className="mt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">
                  Active Product Details: {activeProduct.name}
                </h2>
                <p className="text-[9px] text-[#888]">
                  {activeProduct.category} ·{" "}
                  {activeProduct.sizes.length * activeProduct.colors.length}{" "}
                  variants · Sizes {activeProduct.sizes.join(", ")} ·{" "}
                  {getProductTotalStock(activeProduct.id)} units
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setEditingId(activeProduct.id)
                    setDeletingId(null)
                  }}
                >
                  Edit Product
                </button>
                <button
                  type="button"
                  className="secondary border-red-200 text-red-600"
                  onClick={() => {
                    setDeletingId(activeProduct.id)
                    setEditingId(null)
                  }}
                >
                  Delete
                </button>
                <button
                  type="button"
                  className="secondary"
                  aria-label="Close product details"
                  onClick={() => {
                    setSelectedId(null)
                    setEditingId(null)
                    setDeletingId(null)
                  }}
                >
                  ×
                </button>
              </div>
            </div>
            {editingId === activeProduct.id && (
              <ProductEditor
                key={activeProduct.id}
                product={activeProduct}
                categories={categories}
                currencySymbol={settings.currencySymbol}
                inventory={inventory.filter(
                  (item) => item.productId === activeProduct.id,
                )}
                warehouses={locations.map((location) => location.name)}
                onCancel={() => setEditingId(null)}
                onSave={async (patch, stockChanges) => {
                  await updateProduct(activeProduct.id, patch, stockChanges)
                  setEditingId(null)
                  notify("Product updated.")
                }}
              />
            )}
            {deletingId === activeProduct.id && (
              <div
                role="alertdialog"
                aria-labelledby="delete-product-title"
                className="my-4 rounded-lg border border-red-200 p-4"
              >
                <h3 id="delete-product-title" className="font-semibold">
                  Delete {activeProduct.name}?
                </h3>
                <p className="my-2">
                  This removes the product, its inventory entries, and items in
                  shopping bags. Saved order and purchase history is retained.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="primary bg-red-700"
                    onClick={async () => {
                      try {
                        if (!(await deleteProduct(activeProduct.id)))
                          return notify(
                            "Receive outstanding purchase orders for this product before deleting it.",
                          )
                        setSelectedId(null)
                        setDeletingId(null)
                        notify("Product deleted.")
                      } catch (error) {
                        notify(
                          error instanceof Error
                            ? error.message
                            : "Unable to delete product",
                        )
                      }
                    }}
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setDeletingId(null)}
                  >
                    Cancel deletion
                  </button>
                </div>
              </div>
            )}
            <div className="mt-3 grid gap-4 sm:grid-cols-[130px_1fr]">
              <ProductGallery
                key={activeProduct.id}
                product={activeProduct}
                imageClassName="h-[100px] w-full rounded-md object-cover"
              />
              <div className="min-w-0 overflow-x-auto">
                <p className="label">VARIANT MATRIX & STOCK LEVELS</p>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>SIZE</th>
                      {activeProduct.colors.map((col) => (
                        <th key={col}>{col.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeProduct.sizes.map((s) => (
                      <tr key={s}>
                        <td>
                          <b>{s}</b>
                        </td>
                        {activeProduct.colors.map((col) => {
                          const variants = inventory.filter(
                            (item) =>
                              item.productId === activeProduct.id &&
                              item.size === s &&
                              item.color === col,
                          )
                          const quantity = variants.reduce(
                            (total, item) => total + item.qty,
                            0,
                          )
                          return (
                            <td key={col}>
                              {variants.length
                                ? quantity > 0
                                  ? `${quantity} in stock`
                                  : "Out of stock"
                                : "Not tracked"}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Card>
        )}
      </section>
    </div>
  )
}

function Inventory({
  search,
  notify,
  onPurchase,
}: {
  search: string
  notify: (s: string) => void
  onPurchase: () => void
}) {
  const { inventory, restockInventory } = useStore()
  const pendingStock = useRef(new Map<string, string>())
  const [restocking, setRestocking] = useState(false)
  const [stockMessage, setStockMessage] = useState("")
  const [warehouse, setWarehouse] = useState("All Warehouses")
  const [status, setStatus] = useState("All Statuses")
  const [view, setView] = useState<"cards" | "table">("cards")

  const lowItems = inventory.filter((r) => r.qty <= r.reorderLevel)

  const rows = inventory.filter((r) => {
    const st = getStockStatus(r.qty, r.reorderLevel)
    const matchesSearch = `${r.sku} ${r.productName} ${r.color} ${r.warehouse}`
      .toLowerCase()
      .includes(search.toLowerCase())
    const matchesWarehouse =
      warehouse === "All Warehouses" ||
      r.warehouse.toLowerCase().includes(warehouse.toLowerCase())
    const matchesStatus = status === "All Statuses" || st === status
    return matchesSearch && matchesWarehouse && matchesStatus
  })

  async function restock(sku: string) {
    if (restocking) return
    setRestocking(true)
    setStockMessage("")
    try {
      const requestId = pendingStock.current.get(sku) || crypto.randomUUID()
      pendingStock.current.set(sku, requestId)
      await restockInventory(sku, 10, requestId)
      pendingStock.current.delete(sku)
      setStockMessage(`Supabase confirmed ${sku} stock adjustment (+10 units).`)
    } catch (error) {
      setStockMessage(
        error instanceof Error
          ? error.message
          : "Unable to confirm stock adjustment.",
      )
    } finally {
      setRestocking(false)
    }
  }

  return (
    <div className="space-y-4">
      {stockMessage && <p role="status">{stockMessage}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ed8b00] bg-[#fff3cf] p-3 text-[10px]">
        <div className="flex gap-3">
          <img src={`${ASSETS_BASE}/79a32.svg`} className="size-4" alt="" />
          <div>
            <b>Low Stock Alert</b>
            <p className="text-[9px] text-[#555]">
              There are currently {lowItems.length} SKUs trending below reorder
              levels. Create a purchase order with a supplier, then receive it
              when the goods arrive to update shared stock.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="secondary border-[#ed8b00] text-[#d96900]"
          onClick={onPurchase}
        >
          Create Purchase Order
        </button>
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <div className="flex gap-2">
          <select
            className="control"
            value={warehouse}
            onChange={(e) => setWarehouse(e.target.value)}
          >
            <option>All Warehouses</option>
            <option>Talisay Commercial Center</option>
            <option>Metro Bacolod–Talisay Hub</option>
          </select>
          <select
            className="control"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option>All Statuses</option>
            <option>Low Stock</option>
            <option>Out of Stock</option>
            <option>In Stock</option>
          </select>
        </div>
      </div>
      <div className="flex gap-2" role="group" aria-label="Inventory view">
        <button
          className={view === "cards" ? "primary" : "secondary"}
          aria-pressed={view === "cards"}
          onClick={() => setView("cards")}
        >
          Product cards
        </button>
        <button
          className={view === "table" ? "primary" : "secondary"}
          aria-pressed={view === "table"}
          onClick={() => setView("table")}
        >
          Variant table
        </button>
      </div>
      {view === "cards" ? (
        <InventoryCards rows={rows} notify={notify} />
      ) : (
        <Card>
          <h2 className="mb-3 text-[13px] font-semibold">
            Inventory Level Directory
          </h2>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  {[
                    "SKU",
                    "PRODUCT NAME",
                    "SIZE",
                    "COLOR",
                    "WAREHOUSE",
                    "QTY",
                    "REORDER",
                    "STATUS",
                    "ACTION",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const st = getStockStatus(r.qty, r.reorderLevel)
                  return (
                    <tr key={r.sku}>
                      <td>
                        <b>{r.sku}</b>
                      </td>
                      <td>
                        <span className="flex min-w-40 items-center gap-2">
                          <img
                            src={getImageUrl(r.image)}
                            className="size-6 rounded object-cover"
                            alt=""
                          />
                          <b>{r.productName}</b>
                        </span>
                      </td>
                      <td>{r.size}</td>
                      <td>{r.color}</td>
                      <td>{r.warehouse}</td>
                      <td
                        className={
                          r.qty <= r.reorderLevel ? "text-red-600" : ""
                        }
                      >
                        <b>{r.qty}</b>
                      </td>
                      <td>{r.reorderLevel}</td>
                      <td>
                        <Pill value={st} />
                      </td>
                      <td>
                        <button
                          type="button"
                          disabled={restocking}
                          onClick={() => void restock(r.sku)}
                          className="rounded border border-[#e2e2df] px-2 py-1 text-[9px] font-semibold text-[#006b47] hover:bg-[#e8f4ec]"
                        >
                          +10 Restock
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}

function Customers({ search }: { search: string }) {
  const { customers, orders, settings } = useStore()
  const [selectedId, setSelectedId] = useState(customers[0]?.id || "")

  const rows = customers.filter((c) =>
    `${c.name} ${c.email} ${c.tier}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )
  const client =
    customers.find((c) => c.id === selectedId) || rows[0] || customers[0]

  const clientOrders = orders.filter(
    (o) =>
      o.customerEmail.toLowerCase() === client?.email.toLowerCase() ||
      o.customerName.toLowerCase() === client?.name.toLowerCase(),
  )

  const blackThreshold = 15000
  const progressPct = Math.min(
    100,
    Math.round(((client?.totalSpend || 0) / blackThreshold) * 100),
  )
  const remaining = Math.max(0, blackThreshold - (client?.totalSpend || 0))

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_280px]">
      <Card>
        <h2 className="mb-3 font-semibold">VIP Client Registry</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>CLIENT</th>
              <th>SIZE PREF</th>
              <th>TIER</th>
              <th>TOTAL SPEND</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`cursor-pointer ${
                  client?.id === c.id ? "bg-[#f2f6f4]" : ""
                }`}
              >
                <td>
                  <span className="flex items-center gap-2">
                    <img
                      src={getImageUrl(c.avatar)}
                      className="size-7 rounded-full object-cover"
                      alt=""
                    />
                    <span>
                      <b>{c.name}</b>
                      <small className="block text-[#888]">{c.email}</small>
                    </span>
                  </span>
                </td>
                <td>{c.sizePref}</td>
                <td>
                  <Pill value={c.tier} />
                </td>
                <td>
                  <b>{formatMoney(c.totalSpend, settings.currencySymbol)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {client && (
        <Card>
          <div className="flex gap-3">
            <img
              src={getImageUrl(client.avatar)}
              className="size-10 rounded-full object-cover"
              alt=""
            />
            <div>
              <h2 className="text-sm font-semibold">{client.name}</h2>
              <p className="text-[9px] text-[#888]">
                {client.tier} VIP · Member since {client.memberSince}
              </p>
            </div>
          </div>
          <div className="my-4 rounded-lg bg-[#f2f2f1] p-3">
            <div className="flex justify-between text-[9px]">
              <span>LIFETIME VALUE PROGRESS</span>
              <b className="text-[#006b47]">
                {formatMoney(client.totalSpend, settings.currencySymbol)}
              </b>
            </div>
            <div className="my-2 h-1.5 rounded bg-[#ddd]">
              <div
                className="h-full rounded bg-[#006b47] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-[8px] text-[#888]">
              {remaining > 0
                ? `${formatMoney(remaining, settings.currencySymbol)} spend remaining to unlock Black Tier`
                : "Black Tier Unlocked"}
            </p>
          </div>
          <p className="label">PREFERENCES & SHIPPING</p>
          <Pair a="Preferred Fit" b={client.fitPref} />
          <Pair a="Shipping Address" b={client.shippingAddress} />
          <p className="label mt-5">PURCHASE HISTORY TIMELINE</p>
          {clientOrders.length > 0 ? (
            clientOrders.map((ord) => (
              <div
                key={ord.id}
                className="mb-3 border-l border-[#ccc] pl-3 text-[10px]"
              >
                <div className="flex justify-between">
                  <span>
                    {ord.id} ({ord.status})
                  </span>
                  <b>{formatMoney(ord.total, settings.currencySymbol)}</b>
                </div>
                <small className="text-[#888]">{ord.createdAt}</small>
              </div>
            ))
          ) : (
            <p className="text-[10px] text-[#888]">
              No recent orders recorded.
            </p>
          )}
        </Card>
      )}
    </div>
  )
}

function Sales({
  search,
  notify,
}: {
  search: string
  notify: (s: string) => void
}) {
  const {
    products,
    orders,
    settings,
    placeOrder,
    updateOrderStatus,
    ordersSaving,
    ordersLoading,
  } = useStore()
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || "")
  const activeProd =
    products.find((p) => p.id === selectedProdId) || products[0]
  const [selectedSize, setSize] = useState(activeProd?.sizes[0] || "")
  const [selectedColor, setColor] = useState(activeProd?.colors[0] || "")
  // Catalog refreshes can remove a variant or replace the selected product.
  // Use the same valid values for both the controls and the order payload.
  const size = activeProd?.sizes.includes(selectedSize)
    ? selectedSize
    : activeProd?.sizes[0] || ""
  const color = activeProd?.colors.includes(selectedColor)
    ? selectedColor
    : activeProd?.colors[0] || ""
  const [qty, setQty] = useState(1)
  const [basket, setBasket] = useState<OrderItem[]>([])
  const [posError, setPosError] = useState("")
  const [pay, setPay] = useState("Debit/Credit")
  const [customerName, setCustomerName] = useState("Walk-In VIP Client")
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [registryYear, setRegistryYear] = useState("")
  const [registryMonth, setRegistryMonth] = useState("")
  const [registryStatus, setRegistryStatus] = useState("")
  const [orderActionMessage, setOrderActionMessage] = useState<{
    orderId: string
    text: string
    error: boolean
  } | null>(null)

  const registryYears = [...new Set(orders.flatMap((order) => {
    const day = orderDay(order.createdAt)
    return day ? [day.slice(0, 4)] : []
  }))].sort().reverse()
  const filteredOrders = orders.filter((o) => {
    const day = orderDay(o.createdAt)
    return (!registryYear || day?.slice(0, 4) === registryYear) &&
      (!registryMonth || day?.slice(5, 7) === registryMonth) &&
      (!registryStatus || o.status === registryStatus) &&
      `${o.id} ${o.customerName} ${o.status} ${o.items.map((i) => i.name).join(" ")}`
      .toLowerCase()
      .includes(search.toLowerCase())
  })
  const activeOrder: Order | undefined = orders.find(
    (order) => order.id === selectedOrderId,
  )

  async function changeOrderStatus(status: OrderStatus) {
    if (!activeOrder || ordersSaving) return
    const orderId = activeOrder.id
    setOrderActionMessage(null)
    const saved = await updateOrderStatus(orderId, status)
    setOrderActionMessage({
      orderId,
      error: !saved,
      text: saved
        ? `Order ${orderId} marked as ${status}.`
        : "Supabase could not confirm the update. Refresh orders before retrying.",
    })
  }

  const addToPosBasket = () => {
    if (ordersSaving || !activeProd || !size || !color) return
    const item: OrderItem = {
      productId: activeProd.id,
      sku: `${activeProd.skuPrefix}-${size}`,
      name: activeProd.name,
      size,
      color,
      qty,
      unitPrice: activeProd.price,
      image: activeProd.image,
    }
    setPosError("")
    setBasket((prev) => [...prev, item])
    notify(`${qty}× ${activeProd.name} added to POS basket.`)
  }

  const basketSubtotal = basket.reduce(
    (sum, it) => sum + it.unitPrice * it.qty,
    0,
  )
  const basketTax =
    Math.round(basketSubtotal * (settings.taxRate / 100) * 100) / 100
  const basketTotal = basketSubtotal + basketTax

  const finalizePosOrder = async () => {
    if (ordersSaving) return
    setPosError("")
    const itemsToPlace =
      basket.length > 0
        ? basket
        : activeProd && size && color
          ? [
              {
                productId: activeProd.id,
                sku: `${activeProd.skuPrefix}-${size}`,
                name: activeProd.name,
                size,
                color,
                qty,
                unitPrice: activeProd.price,
                image: activeProd.image,
              },
            ]
          : []
    if (itemsToPlace.length === 0) return
    if (
      itemsToPlace.some((item) => {
        const product = products.find((p) => p.id === item.productId)
        return (
          !product?.sizes.includes(item.size) ||
          !product.colors.includes(item.color)
        )
      })
    ) {
      setPosError(
        "The catalog changed. Clear the basket and select the available products and variants again.",
      )
      return
    }
    const created = await placeOrder({
      customerName: customerName.trim() || "Walk-In Client",
      customerEmail: "pos-walkin@krahilaline.com",
      shippingAddress: "In-Store Pickup · Talisay Commercial Center",
      phone: "+63 917 555 0100",
      items: itemsToPlace,
      paymentMethod: pay,
      channel: "POS",
    })
    if (!created)
      return notify(
        "Order was not confirmed. Check the Supabase error and refresh before retrying.",
      )
    setBasket([])
    setSelectedOrderId(created.id)
    notify(`POS Order ${created.id} placed using ${pay}.`)
  }

  const statuses: OrderStatus[] = [
    "Pending",
    "Processing",
    "Shipped",
    "Delivered",
  ]

  return (
    <div className="grid min-w-0 gap-4 xl:min-h-0 xl:flex-1 xl:grid-cols-[326px_minmax(0,1fr)] xl:items-start">
      <Card className="xl:min-h-0 xl:max-h-full xl:overflow-y-auto xl:overscroll-contain">
        <h2 className="mb-4 text-sm font-semibold">New Customer Order (POS)</h2>
        {posError && (
          <p role="alert" className="mb-4 text-xs text-red-700">
            {posError}
          </p>
        )}
        <fieldset
          disabled={ordersSaving}
          aria-busy={ordersSaving}
          className="min-w-0"
        >
          <Field label="CUSTOMER NAME">
            <input
              className="input"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </Field>
          <Field label="SEARCH CATALOG">
            <select
              className="input"
              value={activeProd?.id}
              onChange={(e) => {
                const p = products.find((x) => x.id === e.target.value)
                setSelectedProdId(e.target.value)
                if (p) {
                  setSize(p.sizes[0] || "M")
                  setColor(p.colors[0] || "Black")
                }
              }}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatMoney(p.price, settings.currencySymbol)})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="SIZE">
              <select
                className="input"
                value={size}
                onChange={(e) => setSize(e.target.value)}
              >
                {(activeProd?.sizes || []).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="COLOR">
              <select
                className="input"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              >
                {(activeProd?.colors || []).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="mb-4 flex items-center justify-between text-[10px]">
            <span>QUANTITY</span>
            <div className="flex items-center gap-3 rounded-md border border-[#e2e2df] px-2 py-1">
              <button
                type="button"
                onClick={() => setQty(Math.max(1, qty - 1))}
              >
                −
              </button>
              <b>{qty}</b>
              <button type="button" onClick={() => setQty(qty + 1)}>
                ＋
              </button>
            </div>
          </div>
          <button
            type="button"
            className="secondary w-full font-semibold"
            disabled={!activeProd || !size || !color}
            onClick={addToPosBasket}
          >
            Add Item to Basket
          </button>
          <hr className="my-4 border-[#e2e2df]" />
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold">
              Order Basket ({basket.length})
            </h3>
            {basket.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setBasket([])
                  setPosError("")
                }}
                className="text-[9px] text-red-600"
              >
                Clear
              </button>
            )}
          </div>
          {basket.length > 0 ? (
            <div className="space-y-2">
              {basket.map((it, idx) => (
                <div
                  key={`${it.sku}-${idx}`}
                  className="flex items-center gap-2"
                >
                  <img
                    src={getImageUrl(it.image)}
                    className="size-8 rounded object-cover"
                    alt=""
                  />
                  <div className="flex-1 text-[9px]">
                    <b>{it.name}</b>
                    <p className="text-[#888]">
                      Size {it.size} · {it.color} · Qty {it.qty}
                    </p>
                  </div>
                  <b className="text-[10px]">
                    {formatMoney(
                      it.unitPrice * it.qty,
                      settings.currencySymbol,
                    )}
                  </b>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-[#888]">
              Basket empty — finalizing will ring up {qty}× {activeProd?.name}.
            </p>
          )}
          <div className="mt-3 space-y-1 text-[10px]">
            <Pair
              a="Subtotal"
              b={formatMoney(
                basket.length > 0
                  ? basketSubtotal
                  : (activeProd?.price || 0) * qty,
                settings.currencySymbol,
              )}
            />
            <Pair
              a={`Tax (${settings.taxRate}%)`}
              b={formatMoney(
                basket.length > 0
                  ? basketTax
                  : ((activeProd?.price || 0) * qty * settings.taxRate) / 100,
                settings.currencySymbol,
              )}
            />
            <Pair
              a="Total Bill Price"
              b={formatMoney(
                basket.length > 0
                  ? basketTotal
                  : (activeProd?.price || 0) *
                      qty *
                      (1 + settings.taxRate / 100),
                settings.currencySymbol,
              )}
              strong
            />
          </div>
          <p className="label mt-4">PAYMENT TYPE</p>
          <div className="grid grid-cols-3 gap-1">
            {["Debit/Credit", "Cash Store", "Bank Link"].map((p) => (
              <button
                type="button"
                onClick={() => setPay(p)}
                className={`secondary px-1 ${
                  pay === p ? "border-[#006b47] bg-[#e7f4ed]" : ""
                }`}
                key={p}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="primary mt-3 w-full"
            disabled={!basket.length && (!activeProd || !size || !color)}
            onClick={finalizePosOrder}
          >
            {ordersSaving
              ? "Placing order…"
              : "Finalize Transaction & Place Order"}
          </button>
        </fieldset>
      </Card>

      <div className="min-w-0 xl:flex xl:h-full xl:min-h-0 xl:flex-col">
        <Card className="flex min-h-0 flex-col xl:h-full">
          <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Order Registry</h2>
            {(ordersLoading || ordersSaving) && (
              <span aria-hidden="true" className="text-[10px] text-[#777]">
                Syncing…
              </span>
            )}
          </div>
          <div className="mb-3 grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="text-xs">
              Year
              <select
                aria-label="Order year"
                className="input mt-1 w-full"
                value={registryYear}
                onChange={(event) => setRegistryYear(event.target.value)}
              >
                <option value="">All years</option>
                {registryYears.map((year) => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              Month
              <select
                aria-label="Order month"
                className="input mt-1 w-full"
                value={registryMonth}
                onChange={(event) => setRegistryMonth(event.target.value)}
              >
                <option value="">All months</option>
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index} value={String(index + 1).padStart(2, "0")}>
                    {new Intl.DateTimeFormat("en", {
                      month: "long",
                      timeZone: "UTC",
                    }).format(new Date(Date.UTC(2000, index, 1)))}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              Status
              <select
                aria-label="Order status"
                className="input mt-1 w-full"
                value={registryStatus}
                onChange={(event) => setRegistryStatus(event.target.value)}
              >
                <option value="">All statuses</option>
                {[...statuses, "Voided"].map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs text-[#666]">
            <span aria-live="polite">
              {filteredOrders.length} of {orders.length} orders · Dates in UTC
            </span>
            {(registryYear || registryMonth || registryStatus) && (
              <button
                type="button"
                className="underline underline-offset-2"
                onClick={() => {
                  setRegistryYear("")
                  setRegistryMonth("")
                  setRegistryStatus("")
                }}
              >
                Clear filters
              </button>
            )}
          </div>
          <OrderTable
            scrollable
            orders={filteredOrders}
            currencySymbol={settings.currencySymbol}
            selectedOrderId={activeOrder?.id}
            onSelect={(order) => setSelectedOrderId(order.id)}
          />
        </Card>
        {activeOrder && (
          <DetailDrawer
            title={`Order details · ${activeOrder.id}`}
            description={`Placed ${activeOrder.createdAt} · ${activeOrder.channel} · ${activeOrder.paymentMethod}`}
            onClose={() => {
              setSelectedOrderId(null)
              setOrderActionMessage(null)
            }}
          >
            {orderActionMessage?.orderId === activeOrder.id && (
              <p
                role={orderActionMessage.error ? "alert" : "status"}
                className={`mb-3 ${
                  orderActionMessage.error ? "text-red-700" : "text-[#006b47]"
                }`}
              >
                {orderActionMessage.text}
              </p>
            )}
            {ordersSaving && (
              <p role="status" className="mb-3 text-[#006b47]">
                Saving order…
              </p>
            )}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {statuses.map((st) => (
                  <button
                    type="button"
                    key={st}
                    disabled={ordersSaving}
                    onClick={() => void changeOrderStatus(st)}
                    className={`rounded-md border px-2 py-1 text-[9px] font-medium ${
                      activeOrder.status === st
                        ? "border-[#006b47] bg-[#006b47] text-white"
                        : "border-[#e2e2df] bg-white hover:bg-[#f4f4f3]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="label">ITEMISED RECEIPTS</p>
                {activeOrder.items.map((it, idx) => (
                  <Pair
                    key={`${it.sku}-${idx}`}
                    a={`${it.qty}× ${it.name} (${it.size}, ${it.color})`}
                    b={formatMoney(
                      it.unitPrice * it.qty,
                      settings.currencySymbol,
                    )}
                  />
                ))}
                <hr className="my-2 border-[#e2e2df]" />
                <Pair
                  a="Grand Total"
                  b={formatMoney(activeOrder.total, settings.currencySymbol)}
                  strong
                />
              </div>
              <div>
                <p className="label">SHIPPING INFORMATION</p>
                <b className="text-[10px]">{activeOrder.customerName}</b>
                <p className="text-[9px] text-[#777]">
                  {activeOrder.shippingAddress}
                  <br />
                  Email: {activeOrder.customerEmail}
                  <br />
                  Mobile: {activeOrder.phone}
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="secondary text-red-600"
                disabled={ordersSaving}
                onClick={() => void changeOrderStatus("Voided")}
              >
                Void Order
              </button>
              <button
                type="button"
                className="primary"
                disabled={ordersSaving}
                onClick={() => downloadOrderDocuments(activeOrder, settings)}
              >
                Generate Invoice & Labels
              </button>
            </div>
          </DetailDrawer>
        )}
      </div>
    </div>
  )
}

function Settings({ notify }: { notify: (s: string) => void }) {
  const {
    settings,
    locations,
    updateSettings,
    addLocation,
    resetLocalPreferences,
  } = useStore()
  const [brandName, setBrandName] = useState(settings.brandName)
  const [tagline, setTagline] = useState(settings.tagline)
  const [taxRate, setTaxRate] = useState(String(settings.taxRate))
  useEffect(() => {
    setBrandName(settings.brandName)
    setTagline(settings.tagline)
    setTaxRate(String(settings.taxRate))
  }, [settings.brandName, settings.tagline, settings.taxRate])
  const [addingLoc, setAddingLoc] = useState(false)
  const [locName, setLocName] = useState("")
  const [locAddress, setLocAddress] = useState("")

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
        <Card>
          <h2 className="mb-3 font-semibold">Brand Profile</h2>
          <Field label="COMPANY NAME">
            <input
              className="input"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
            />
          </Field>
          <Field label="TAGLINE / SLOGAN">
            <input
              className="input"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <button
              type="button"
              className="primary"
              onClick={() => {
                updateSettings({ brandName, tagline })
                notify("Brand profile saved across Admin & Storefront.")
              }}
            >
              Save Brand Profile
            </button>
            <button
              type="button"
              className="secondary text-red-600"
              onClick={() => {
                resetLocalPreferences()
                notify("Local preferences reset to defaults.")
              }}
            >
              Reset Local Preferences
            </button>
          </div>
        </Card>
        <Card>
          <div className="mb-3 flex justify-between">
            <h2 className="font-semibold">Store & Warehouse Locations</h2>
            <button
              type="button"
              className="rounded-md bg-[#e4f5eb] px-3 py-1 text-[10px] text-[#006b47]"
              onClick={() => setAddingLoc(!addingLoc)}
            >
              {addingLoc ? "Cancel" : "+ Add Location"}
            </button>
          </div>
          {addingLoc && (
            <div className="mb-3 grid gap-2 rounded-lg border border-[#e2e2df] p-3 sm:grid-cols-3">
              <input
                className="input"
                placeholder="Location Name"
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
              />
              <input
                className="input"
                placeholder="Address"
                value={locAddress}
                onChange={(e) => setLocAddress(e.target.value)}
              />
              <button
                type="button"
                className="primary"
                onClick={() => {
                  if (!locName.trim()) return
                  addLocation({
                    type: "Boutique",
                    name: locName.trim(),
                    address: locAddress.trim() || "Main Commercial District",
                  })
                  setLocName("")
                  setLocAddress("")
                  setAddingLoc(false)
                  notify("New store location added.")
                }}
              >
                Save Location
              </button>
            </div>
          )}
          <table className="data-table">
            <thead>
              <tr>
                <th>TYPE</th>
                <th>NAME / ADDRESS</th>
                <th>SYNC STATUS</th>
              </tr>
            </thead>
            <tbody>
              {locations.map((loc) => (
                <tr key={loc.id}>
                  <td>
                    <b>{loc.type}</b>
                  </td>
                  <td>
                    <b>{loc.name}</b>
                    <small className="block text-[#888]">{loc.address}</small>
                  </td>
                  <td>
                    <Pill value={loc.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <h2 className="mb-3 font-semibold">Tax Configuration</h2>
          <Field label="Sales / VAT Rate (%)">
            <input
              className="input"
              type="number"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
            />
          </Field>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              updateSettings({ taxRate: Math.max(0, Number(taxRate) || 0) })
              notify("Tax rate updated for POS & Customer Checkout.")
            }}
          >
            Save Taxes
          </button>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Currency Preferences</h2>
          <p className="label">BASE ENTERPRISE CURRENCY</p>
          <select
            className="input"
            value={settings.currencySymbol}
            onChange={(e) => updateSettings({ currencySymbol: e.target.value })}
          >
            <option value="₱">PHP (₱) - Philippine Peso</option>
            <option value="$">USD ($) - US Dollar</option>
          </select>
          <div className="mt-2 flex justify-between text-[10px]">
            <span className="text-[#777]">FORMAT PREVIEW</span>
            <b className="text-[#006b47]">
              {formatMoney(1240, settings.currencySymbol)}
            </b>
          </div>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Sync & Alerts</h2>
          <div className="flex justify-between">
            <div>
              <b className="text-[11px]">Multi-Store Realtime Sync</b>
              <p className="text-[8px] text-[#888]">
                Share stock counts instantly
              </p>
            </div>
            <Toggle
              value={settings.realtimeSync}
              onChange={(v) => updateSettings({ realtimeSync: v })}
            />
          </div>
          <div className="mt-3 flex justify-between">
            <div>
              <b className="text-[11px]">Low Stock Alerts Notification</b>
              <p className="text-[8px] text-[#888]">
                Email alerts when stock falls
              </p>
            </div>
            <Toggle
              value={settings.lowStockAlerts}
              onChange={(v) => updateSettings({ lowStockAlerts: v })}
            />
          </div>
        </Card>
      </div>
    </div>
  )
}

function Staff({
  search,
  notify,
}: {
  search: string
  notify: (s: string) => void
}) {
  const { staff, toggleStaffActive, inviteStaff } = useStore()
  const [selectedId, setSelectedId] = useState(staff[0]?.id || "")
  const [inviting, setInviting] = useState(false)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [role, setRole] = useState("Store Cashier")

  const rows = staff.filter((r) =>
    `${r.name} ${r.email} ${r.role} ${r.store}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )
  const member = staff.find((s) => s.id === selectedId) || rows[0] || staff[0]

  const handleInvite = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim()) return notify("Enter name and email.")
    inviteStaff({
      name: name.trim(),
      email: email.trim(),
      role,
      store: "Talisay Commercial Center",
    })
    notify(`Invitation sent to ${name.trim()}.`)
    setName("")
    setEmail("")
    setInviting(false)
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_242px]">
      <div className="space-y-4">
        <Card>
          <div className="mb-3 flex justify-between">
            <h2 className="font-semibold">Active Staff Directory</h2>
            <button
              type="button"
              className="primary"
              onClick={() => setInviting(!inviting)}
            >
              {inviting ? "Cancel" : "＋ Invite New Staff Member"}
            </button>
          </div>
          {inviting && (
            <form
              onSubmit={handleInvite}
              className="mb-4 grid gap-2 rounded-lg border border-[#e2e2df] p-3 sm:grid-cols-4"
            >
              <input
                className="input"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <input
                className="input"
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <select
                className="input"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option>Store Cashier</option>
                <option>Warehouse Mgr</option>
                <option>Admin</option>
              </select>
              <button type="submit" className="primary">
                Send Invite
              </button>
            </form>
          )}
          <table className="data-table">
            <thead>
              <tr>
                <th>STAFF MEMBER</th>
                <th>ROLE TIER</th>
                <th>STORE ASSIGNMENT</th>
                <th>STATUS</th>
                <th>LAST LOGIN</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setSelectedId(r.id)}
                  className={`cursor-pointer ${
                    member?.id === r.id ? "bg-[#f2f6f4]" : ""
                  }`}
                >
                  <td>
                    <span className="flex items-center gap-2">
                      <img
                        src={getImageUrl(r.avatar)}
                        className="size-7 rounded-full object-cover"
                        alt=""
                      />
                      <span>
                        <b>{r.name}</b>
                        <small className="block text-[#888]">{r.email}</small>
                      </span>
                    </span>
                  </td>
                  <td>
                    <Pill value={r.role} />
                  </td>
                  <td>{r.store}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <Toggle
                      value={r.active}
                      onChange={() => toggleStaffActive(r.id)}
                    />
                  </td>
                  <td>{r.lastLogin}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
      {member && (
        <Card>
          <div className="flex gap-3">
            <img
              src={getImageUrl(member.avatar)}
              className="size-10 rounded-full object-cover"
              alt=""
            />
            <div>
              <h2 className="font-semibold">{member.name}</h2>
              <p className="text-[9px] text-[#888]">Staff Profile</p>
            </div>
          </div>
          <hr className="my-4 border-[#e2e2df]" />
          <p className="label">ADMINISTRATOR METADATA</p>
          <Pair a="System Access Tier" b={member.role} />
          <Pair a="Store Assignment" b={member.store} />
          <Pair a="Status" b={member.active ? "Active" : "Suspended"} />
          <hr className="my-4 border-[#e2e2df]" />
          <button
            type="button"
            className="secondary mt-2 w-full text-red-600"
            onClick={() => {
              if (member.active) toggleStaffActive(member.id)
              notify(`Access revoked for ${member.name}.`)
            }}
          >
            Revoke Access Key
          </button>
        </Card>
      )}
    </div>
  )
}
