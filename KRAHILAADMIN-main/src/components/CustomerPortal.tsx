import { FormEvent, useState } from "react"
import { ASSETS_BASE, formatMoney, useStore } from "../store"
import { CustomerPage, Order, Product } from "../types"
import { Card, Field, Pair, Pill } from "./ui"

export function CustomerPortal({
  notify,
  onSwitchToAdmin,
}: {
  notify: (msg: string) => void
  onSwitchToAdmin: () => void
}) {
  const {
    products,
    cart,
    orders,
    customers,
    activeCustomer,
    settings,
    setActiveCustomerId,
    registerCustomer,
    updateCustomerProfile,
    addToCart,
    updateCartQty,
    removeFromCart,
    placeOrder,
    getVariantStock,
    getProductTotalStock,
  } = useStore()

  const [page, setPage] = useState<CustomerPage>("Storefront")
  const [search, setSearch] = useState("")
  const [selectedProductId, setSelectedProductId] = useState<string>(
    products[0]?.id || "",
  )

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0)
  const myOrders = orders.filter(
    (o) =>
      o.customerEmail.toLowerCase() === activeCustomer.email.toLowerCase() ||
      o.customerName.toLowerCase() === activeCustomer.name.toLowerCase(),
  )

  const openProduct = (prod: Product) => {
    setSelectedProductId(prod.id)
    setPage("ProductDetail")
  }

  return (
    <div className="min-h-dvh bg-[#f5f5f4] text-[#111]">
      {/* Customer Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#e2e2df] bg-white">
        <div className="mx-auto flex h-[56px] max-w-6xl items-center justify-between gap-3 px-4 md:px-6">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setPage("Storefront")}
              className="flex items-center gap-2 text-left"
            >
              <div className="grid size-6 place-items-center rounded-[4px] bg-[#111] text-[11px] font-bold text-white">
                K
              </div>
              <span className="text-[13px] font-bold tracking-tight">
                {settings.brandName}
              </span>
            </button>
            <nav className="hidden items-center gap-1 md:flex">
              {(
                [
                  ["Storefront", "Shop Catalog"],
                  ["Orders", `My Orders (${myOrders.length})`],
                  ["Account", "Account"],
                ] as [CustomerPage, string][]
              ).map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  onClick={() => setPage(key)}
                  className={`rounded-md px-3 py-1.5 text-[11px] transition ${
                    page === key ||
                    (page === "ProductDetail" && key === "Storefront")
                      ? "bg-[#f2f2f1] font-semibold text-[#111]"
                      : "text-[#555] hover:text-[#111]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="hidden h-[28px] w-[200px] items-center gap-2 rounded-md border border-[#e2e2df] bg-[#fafafa] px-2.5 sm:flex">
              <img src={`${ASSETS_BASE}/39b41.svg`} className="size-3.5" alt="" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  if (page !== "Storefront") setPage("Storefront")
                }}
                className="min-w-0 flex-1 bg-transparent text-[10px] outline-none"
                placeholder="Search coats, denim, knitwear..."
              />
            </label>

            <button
              type="button"
              onClick={() => setPage("Cart")}
              className="relative flex items-center gap-1.5 rounded-md border border-[#e2e2df] bg-white px-3 py-1.5 text-[10px] font-semibold hover:bg-[#f4f4f3]"
            >
              <span>Bag</span>
              <span className="grid min-w-[18px] place-items-center rounded-full bg-[#006b47] px-1 text-[9px] text-white">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPage("Account")}
              className="hidden items-center gap-1.5 rounded-full border border-[#e2e2df] py-0.5 pl-1 pr-2.5 text-[10px] hover:bg-[#f4f4f3] sm:flex"
            >
              <img
                src={`${ASSETS_BASE}/${activeCustomer.avatar}`}
                className="size-5 rounded-full object-cover"
                alt=""
              />
              <span className="max-w-[90px] truncate font-medium">
                {activeCustomer.name.split(" ")[0]}
              </span>
            </button>

            <button
              type="button"
              onClick={onSwitchToAdmin}
              className="rounded-md bg-[#111] px-2.5 py-1.5 text-[10px] font-semibold text-white transition hover:bg-[#333]"
            >
              Admin Portal
            </button>
          </div>
        </div>

        {/* Mobile sub-nav */}
        <div className="flex gap-1 border-t border-[#e2e2df] px-3 py-2 md:hidden">
          {(
            [
              ["Storefront", "Catalog"],
              ["Cart", `Bag (${cartCount})`],
              ["Orders", `Orders (${myOrders.length})`],
              ["Account", "Account"],
            ] as [CustomerPage, string][]
          ).map(([key, label]) => (
            <button
              type="button"
              key={key}
              onClick={() => setPage(key)}
              className={`flex-1 rounded-md py-1.5 text-[10px] ${
                page === key
                  ? "bg-[#111] font-semibold text-white"
                  : "bg-[#f5f5f4] text-[#444]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 md:p-6">
        {page === "Storefront" && (
          <StorefrontView
            products={products}
            search={search}
            currencySymbol={settings.currencySymbol}
            getProductTotalStock={getProductTotalStock}
            onSelectProduct={openProduct}
            onQuickAdd={(prod) => {
              const size = prod.sizes[0] || "M"
              const color = prod.colors[0] || "Black"
              addToCart({
                productId: prod.id,
                sku: `${prod.skuPrefix}-${size}`,
                name: prod.name,
                size,
                color,
                qty: 1,
                unitPrice: prod.price,
                image: prod.image,
              })
              notify(`Added ${prod.name} (${size}, ${color}) to your bag.`)
            }}
          />
        )}

        {page === "ProductDetail" && (
          <ProductDetailView
            key={selectedProductId}
            product={
              products.find((p) => p.id === selectedProductId) || products[0]
            }
            currencySymbol={settings.currencySymbol}
            getVariantStock={getVariantStock}
            onBack={() => setPage("Storefront")}
            onAddToCart={(item) => {
              addToCart(item)
              notify(`Added ${item.qty}× ${item.name} to your bag.`)
            }}
            onGoToCart={() => setPage("Cart")}
          />
        )}

        {page === "Cart" && (
          <CartCheckoutView
            key={activeCustomer.id}
            cart={cart}
            activeCustomer={activeCustomer}
            taxRate={settings.taxRate}
            currencySymbol={settings.currencySymbol}
            onUpdateQty={updateCartQty}
            onRemove={removeFromCart}
            onBackToShop={() => setPage("Storefront")}
            onPlaceOrder={async (payload) => {
              const order = await placeOrder({
                ...payload,
                items: cart,
                channel: "Online",
              })
              if (!order) return notify("Supabase could not confirm your order. Refresh My Orders before retrying.")
              notify(
                `Order ${order.id} confirmed! Track it live in My Orders.`,
              )
              setPage("Orders")
            }}
          />
        )}

        {page === "Orders" && (
          <CustomerOrdersView
            myOrders={myOrders}
            allOrders={orders}
            activeCustomerName={activeCustomer.name}
            currencySymbol={settings.currencySymbol}
            onShopNow={() => setPage("Storefront")}
          />
        )}

        {page === "Account" && (
          <CustomerAccountView
            key={activeCustomer.id}
            activeCustomer={activeCustomer}
            customers={customers}
            myOrders={myOrders}
            currencySymbol={settings.currencySymbol}
            onSelectCustomer={(id) => {
              setActiveCustomerId(id)
              notify("Switched customer profile.")
            }}
            onRegister={(input) => {
              const created = registerCustomer(input)
              notify(`Welcome, ${created.name}! Account created.`)
            }}
            onUpdateProfile={(patch) => {
              updateCustomerProfile(activeCustomer.id, patch)
              notify("Account preferences saved & synced.")
            }}
          />
        )}
      </main>
    </div>
  )
}

function StorefrontView({
  products,
  search,
  currencySymbol,
  getProductTotalStock,
  onSelectProduct,
  onQuickAdd,
}: {
  products: Product[]
  search: string
  currencySymbol: string
  getProductTotalStock: (id: string) => number
  onSelectProduct: (p: Product) => void
  onQuickAdd: (p: Product) => void
}) {
  const [category, setCategory] = useState("All")
  const [sizeFilter, setSizeFilter] = useState("All")
  const [maxPrice, setMaxPrice] = useState(2000)
  const [sortBy, setSortBy] = useState("featured")

  const filtered = products
    .filter((p) => {
      const matchesCat = category === "All" || p.category === category
      const matchesSize = sizeFilter === "All" || p.sizes.includes(sizeFilter)
      const matchesPrice = p.price <= maxPrice
      const matchesSearch =
        `${p.name} ${p.category} ${p.material}`
          .toLowerCase()
          .includes(search.toLowerCase())
      return matchesCat && matchesSize && matchesPrice && matchesSearch
    })
    .sort((a, b) => {
      if (sortBy === "price-asc") return a.price - b.price
      if (sortBy === "price-desc") return b.price - a.price
      return 0
    })

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#e2e2df] bg-white p-6 md:p-8">
        <div className="grid items-center gap-6 md:grid-cols-[1.4fr_1fr]">
          <div>
            <span className="inline-block rounded-full bg-[#e8f4ec] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-[#006b47]">
              Autumn / Winter Collection 2026
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight md:text-3xl">
              Tailored Outerwear & Japanese Selvage Denim
            </h1>
            <p className="mt-2 max-w-lg text-xs leading-relaxed text-[#555]">
              Crafted with Huddersfield Melton wool and Kuroki Mill denim.
              Real-time boutique stock synced directly from our Talisay & Metro
              Bacolod hubs.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCategory("Outerwear")}
                className="primary"
              >
                Shop Outerwear
              </button>
              <button
                type="button"
                onClick={() => setCategory("All")}
                className="secondary"
              >
                View Full Catalog
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <img
              src={`${ASSETS_BASE}/b3cb1.png`}
              className="h-36 w-full rounded-xl object-cover"
              alt="Chelsea Wool Trench"
            />
            <img
              src={`${ASSETS_BASE}/654f4.png`}
              className="h-36 w-full rounded-xl object-cover"
              alt="Suede Shearling Jacket"
            />
          </div>
        </div>
      </section>

      {/* Catalog Grid + Filters */}
      <div className="grid gap-5 lg:grid-cols-[190px_1fr]">
        <aside className="space-y-5 text-[10px]">
          <Card>
            <p className="label">CATEGORY</p>
            <div className="flex flex-wrap gap-1.5">
              {["All", "Outerwear", "Denim", "Tops"].map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`chip ${category === c ? "active" : ""}`}
                >
                  {c}
                </button>
              ))}
            </div>

            <p className="label mt-5">SIZE</p>
            <div className="flex flex-wrap gap-1.5">
              {["All", "XS", "S", "M", "L", "XL"].map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setSizeFilter(s)}
                  className={`chip ${sizeFilter === s ? "active" : ""}`}
                >
                  {s}
                </button>
              ))}
            </div>

            <p className="label mt-5">MAX PRICE</p>
            <input
              type="range"
              className="w-full accent-[#006b47]"
              min={300}
              max={2000}
              step={50}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
            />
            <div className="flex justify-between text-[10px] text-[#666]">
              <span>{currencySymbol}300</span>
              <b>{formatMoney(maxPrice, currencySymbol)}</b>
            </div>
          </Card>
        </aside>

        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs">
              <b>{filtered.length} Pieces</b>{" "}
              <span className="text-[#777]">in {category}</span>
            </p>
            <select
              className="control"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {filtered.map((p) => {
              const stock = getProductTotalStock(p.id)
              const out = stock <= 0
              return (
                <div
                  key={p.id}
                  className="card flex flex-col justify-between p-3 transition hover:border-[#bbb]"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectProduct(p)}
                      className="relative block w-full overflow-hidden rounded-lg text-left"
                    >
                      <img
                        src={`${ASSETS_BASE}/${p.image}`}
                        className="h-[190px] w-full rounded-lg object-cover transition duration-300 hover:scale-[1.02]"
                        alt={p.name}
                      />
                      {p.badge && (
                        <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[8px] font-semibold text-[#111]">
                          {p.badge}
                        </span>
                      )}
                    </button>
                    <div className="mt-2.5 flex items-center justify-between text-[9px] uppercase text-[#888]">
                      <span>{p.category}</span>
                      <span
                        className={
                          out
                            ? "font-semibold text-red-600"
                            : stock < 20
                              ? "font-semibold text-amber-700"
                              : "text-[#006b47]"
                        }
                      >
                        {out
                          ? "Out of Stock"
                          : stock < 20
                            ? `Low Stock (${stock})`
                            : "In Stock"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectProduct(p)}
                      className="mt-1 block text-left text-xs font-semibold hover:underline"
                    >
                      {p.name}
                    </button>
                    <p className="mt-0.5 line-clamp-2 text-[10px] text-[#666]">
                      {p.material}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[#f0f0ee] pt-2.5">
                    <b className="text-xs">
                      {formatMoney(p.price, currencySymbol)}
                    </b>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(p)}
                        className="secondary px-2 py-1 text-[9px]"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        disabled={out}
                        onClick={() => onQuickAdd(p)}
                        className="primary px-2.5 py-1 text-[9px] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        + Bag
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          {filtered.length === 0 && (
            <Card className="py-10 text-center text-xs text-[#777]">
              No products match your current filters.
            </Card>
          )}
        </section>
      </div>
    </div>
  )
}

function ProductDetailView({
  product,
  currencySymbol,
  getVariantStock,
  onBack,
  onAddToCart,
  onGoToCart,
}: {
  product: Product
  currencySymbol: string
  getVariantStock: (productId: string, size: string, color: string) => number
  onBack: () => void
  onAddToCart: (item: {
    productId: string
    sku: string
    name: string
    size: string
    color: string
    qty: number
    unitPrice: number
    image: string
  }) => void
  onGoToCart: () => void
}) {
  const [size, setSize] = useState(product.sizes[0] || "M")
  const [color, setColor] = useState(product.colors[0] || "Black")
  const [qty, setQty] = useState(1)

  const available = getVariantStock(product.id, size, color)

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="secondary text-[10px] font-medium"
      >
        ← Back to Catalog
      </button>

      <Card className="p-5 md:p-7">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <img
              src={`${ASSETS_BASE}/${product.image}`}
              className="h-[340px] w-full rounded-xl object-cover"
              alt={product.name}
            />
            {product.detailImage && (
              <div className="flex items-center gap-3 rounded-lg border border-[#e2e2df] p-2">
                <img
                  src={`${ASSETS_BASE}/${product.detailImage}`}
                  className="size-14 rounded object-cover"
                  alt="Textile detail"
                />
                <div className="text-[10px]">
                  <b>Fabric & Craftsmanship</b>
                  <p className="text-[#777]">{product.material}</p>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#888]">
                {product.category} · {product.skuPrefix}
              </p>
              <h1 className="mt-1 text-2xl font-bold">{product.name}</h1>
              <p className="mt-2 text-lg font-bold text-[#006b47]">
                {formatMoney(product.price, currencySymbol)}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-[#555]">
                {product.description}
              </p>

              <div className="mt-5">
                <p className="label">SELECT COLOR</p>
                <div className="flex flex-wrap gap-2">
                  {product.colors.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setColor(c)}
                      className={`chip ${color === c ? "active" : ""}`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <p className="label">SELECT SIZE</p>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map((s) => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => setSize(s)}
                      className={`chip min-w-[40px] ${
                        size === s ? "active" : ""
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-lg bg-[#f5f5f4] p-3 text-[10px]">
                <span>
                  Availability for <b>{size}</b> / <b>{color}</b>:
                </span>
                <b
                  className={
                    available > 0 ? "text-[#006b47]" : "text-red-600"
                  }
                >
                  {available > 0 ? `${available} units in stock` : "Out of Stock"}
                </b>
              </div>
            </div>

            <div className="mt-6 space-y-2.5 border-t border-[#e2e2df] pt-4">
              <div className="flex items-center justify-between text-xs">
                <span>Quantity</span>
                <div className="flex items-center gap-3 rounded-md border border-[#e2e2df] px-3 py-1">
                  <button
                    type="button"
                    onClick={() => setQty(Math.max(1, qty - 1))}
                  >
                    −
                  </button>
                  <b>{qty}</b>
                  <button
                    type="button"
                    onClick={() =>
                      setQty(Math.min(Math.max(1, available), qty + 1))
                    }
                  >
                    ＋
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={available <= 0}
                  onClick={() =>
                    onAddToCart({
                      productId: product.id,
                      sku: `${product.skuPrefix}-${size}`,
                      name: product.name,
                      size,
                      color,
                      qty,
                      unitPrice: product.price,
                      image: product.image,
                    })
                  }
                  className="primary py-3 text-xs disabled:opacity-50"
                >
                  Add to Bag
                </button>
                <button
                  type="button"
                  onClick={onGoToCart}
                  className="secondary py-3 text-xs font-semibold"
                >
                  View Bag & Checkout →
                </button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}

function CartCheckoutView({
  cart,
  activeCustomer,
  taxRate,
  currencySymbol,
  onUpdateQty,
  onRemove,
  onBackToShop,
  onPlaceOrder,
}: {
  cart: {
    productId: string
    sku: string
    name: string
    size: string
    color: string
    qty: number
    unitPrice: number
    image: string
  }[]
  activeCustomer: {
    name: string
    email: string
    phone: string
    shippingAddress: string
  }
  taxRate: number
  currencySymbol: string
  onUpdateQty: (sku: string, size: string, color: string, qty: number) => void
  onRemove: (sku: string, size: string, color: string) => void
  onBackToShop: () => void
  onPlaceOrder: (payload: {
    customerName: string
    customerEmail: string
    shippingAddress: string
    phone: string
    paymentMethod: string
  }) => void
}) {
  const [name, setName] = useState(activeCustomer.name)
  const [email, setEmail] = useState(activeCustomer.email)
  const [phone, setPhone] = useState(activeCustomer.phone)
  const [address, setAddress] = useState(activeCustomer.shippingAddress)
  const [paymentMethod, setPaymentMethod] = useState("Debit/Credit")

  const subtotal = cart.reduce((sum, it) => sum + it.unitPrice * it.qty, 0)
  const tax = Math.round(subtotal * (taxRate / 100) * 100) / 100
  const total = subtotal + tax

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (cart.length === 0) return
    onPlaceOrder({
      customerName: name.trim() || activeCustomer.name,
      customerEmail: email.trim() || activeCustomer.email,
      shippingAddress: address.trim() || activeCustomer.shippingAddress,
      phone: phone.trim() || activeCustomer.phone,
      paymentMethod,
    })
  }

  if (cart.length === 0) {
    return (
      <Card className="py-12 text-center">
        <h1 className="text-lg font-bold">Your Shopping Bag is Empty</h1>
        <p className="mt-1 text-xs text-[#777]">
          Explore our Autumn / Winter tailored outerwear and selvage denim.
        </p>
        <button
          type="button"
          onClick={onBackToShop}
          className="primary mt-4 px-5 py-2.5"
        >
          Browse Catalog
        </button>
      </Card>
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-base font-bold">Shopping Bag ({cart.length})</h1>
          <button
            type="button"
            onClick={onBackToShop}
            className="text-[10px] font-semibold text-[#006b47] hover:underline"
          >
            + Continue Shopping
          </button>
        </div>
        <div className="divide-y divide-[#e2e2df]">
          {cart.map((item) => (
            <div
              key={`${item.sku}-${item.size}-${item.color}`}
              className="flex items-center gap-3 py-3"
            >
              <img
                src={`${ASSETS_BASE}/${item.image}`}
                className="size-16 rounded-lg object-cover"
                alt={item.name}
              />
              <div className="min-w-0 flex-1">
                <b className="block truncate text-xs">{item.name}</b>
                <p className="text-[10px] text-[#777]">
                  Size {item.size} · {item.color}
                </p>
                <p className="mt-1 text-[11px] font-semibold">
                  {formatMoney(item.unitPrice, currencySymbol)}
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-md border border-[#e2e2df] px-2 py-1 text-[10px]">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateQty(item.sku, item.size, item.color, item.qty - 1)
                  }
                >
                  −
                </button>
                <b>{item.qty}</b>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateQty(item.sku, item.size, item.color, item.qty + 1)
                  }
                >
                  ＋
                </button>
              </div>
              <button
                type="button"
                onClick={() => onRemove(item.sku, item.size, item.color)}
                className="text-[10px] text-red-600 hover:underline"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="mb-4 text-base font-bold">Express Checkout</h2>
        <form onSubmit={handleSubmit}>
          <Field label="FULL NAME">
            <input
              className="input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="EMAIL">
              <input
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="PHONE">
              <input
                className="input"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>
          </div>
          <Field label="SHIPPING ADDRESS">
            <input
              className="input"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </Field>

          <p className="label">PAYMENT METHOD</p>
          <div className="mb-4 grid grid-cols-3 gap-1.5">
            {["Debit/Credit", "GCash / E-Wallet", "Cash on Delivery"].map(
              (m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  className={`secondary px-1.5 py-2 text-[9px] ${
                    paymentMethod === m
                      ? "border-[#006b47] bg-[#e7f4ed] font-semibold"
                      : ""
                  }`}
                >
                  {m}
                </button>
              ),
            )}
          </div>

          <div className="space-y-1.5 border-t border-[#e2e2df] pt-3">
            <Pair a="Subtotal" b={formatMoney(subtotal, currencySymbol)} />
            <Pair
              a={`Tax (${taxRate}%)`}
              b={formatMoney(tax, currencySymbol)}
            />
            <Pair a="Express Shipping" b="Complimentary" />
            <hr className="my-2 border-[#e2e2df]" />
            <Pair
              a="Order Total"
              b={formatMoney(total, currencySymbol)}
              strong
            />
          </div>

          <button type="submit" className="primary mt-4 w-full py-3 text-xs">
            Place Order · {formatMoney(total, currencySymbol)}
          </button>
        </form>
      </Card>
    </div>
  )
}

function CustomerOrdersView({
  myOrders,
  allOrders,
  activeCustomerName,
  currencySymbol,
  onShopNow,
}: {
  myOrders: Order[]
  allOrders: Order[]
  activeCustomerName: string
  currencySymbol: string
  onShopNow: () => void
}) {
  const [showAllDemo, setShowAllDemo] = useState(false)
  const list = showAllDemo ? allOrders : myOrders
  const steps = ["Pending", "Processing", "Shipped", "Delivered"]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold">
            {showAllDemo
              ? "All Store Orders"
              : `Orders for ${activeCustomerName}`}
          </h1>
          <p className="text-[11px] text-[#666]">
            Live fulfillment status synced with the Krahila Admin Portal.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAllDemo(!showAllDemo)}
          className="secondary text-[10px]"
        >
          {showAllDemo ? "Show Only My Orders" : "View All Store Orders"}
        </button>
      </div>

      {list.length === 0 ? (
        <Card className="py-10 text-center">
          <p className="text-xs text-[#666]">
            You haven&apos;t placed any orders yet under this account.
          </p>
          <button
            type="button"
            onClick={onShopNow}
            className="primary mt-3 px-4 py-2"
          >
            Start Shopping
          </button>
        </Card>
      ) : (
        <div className="space-y-4">
          {list.map((order) => {
            const stepIdx = steps.indexOf(order.status)
            return (
              <Card key={order.id}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e2df] pb-3">
                  <div>
                    <b className="text-sm">{order.id}</b>
                    <span className="ml-2 text-[10px] text-[#777]">
                      {order.createdAt} · {order.paymentMethod}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Pill value={order.status} />
                    <b className="text-sm">
                      {formatMoney(order.total, currencySymbol)}
                    </b>
                  </div>
                </div>

                {order.status !== "Voided" && (
                  <div className="my-4 grid grid-cols-4 gap-2">
                    {steps.map((st, idx) => {
                      const done = stepIdx >= idx
                      return (
                        <div key={st} className="text-center">
                          <div
                            className={`mb-1 h-1.5 rounded-full ${
                              done ? "bg-[#006b47]" : "bg-[#e2e2df]"
                            }`}
                          />
                          <span
                            className={`text-[9px] ${
                              done
                                ? "font-semibold text-[#006b47]"
                                : "text-[#888]"
                            }`}
                          >
                            {st}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    {order.items.map((it, idx) => (
                      <div
                        key={`${it.sku}-${idx}`}
                        className="flex items-center gap-2.5"
                      >
                        <img
                          src={`${ASSETS_BASE}/${it.image}`}
                          className="size-10 rounded object-cover"
                          alt=""
                        />
                        <div className="text-[10px]">
                          <b>{it.name}</b>
                          <p className="text-[#777]">
                            {it.qty}× · Size {it.size} · {it.color}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg bg-[#f5f5f4] p-3 text-[10px]">
                    <p className="label mb-1">DELIVERY DESTINATION</p>
                    <b>{order.customerName}</b>
                    <p className="text-[#666]">{order.shippingAddress}</p>
                    <p className="text-[#666]">{order.phone}</p>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

function CustomerAccountView({
  activeCustomer,
  customers,
  myOrders,
  currencySymbol,
  onSelectCustomer,
  onRegister,
  onUpdateProfile,
}: {
  activeCustomer: {
    id: string
    name: string
    email: string
    phone: string
    sizePref: string
    fitPref: string
    tier: string
    totalSpend: number
    shippingAddress: string
    avatar: string
    memberSince: string
  }
  customers: {
    id: string
    name: string
    email: string
    tier: string
  }[]
  myOrders: Order[]
  currencySymbol: string
  onSelectCustomer: (id: string) => void
  onRegister: (input: {
    name: string
    email: string
    phone: string
    shippingAddress: string
  }) => void
  onUpdateProfile: (patch: {
    shippingAddress?: string
    phone?: string
    sizePref?: string
    fitPref?: string
  }) => void
}) {
  const [address, setAddress] = useState(activeCustomer.shippingAddress)
  const [phone, setPhone] = useState(activeCustomer.phone)
  const [sizePref, setSizePref] = useState(activeCustomer.sizePref)
  const [fitPref, setFitPref] = useState(activeCustomer.fitPref)

  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [newPhone, setNewPhone] = useState("")
  const [newAddress, setNewAddress] = useState("")

  const handleCreate = (e: FormEvent) => {
    e.preventDefault()
    if (!newName.trim() || !newEmail.trim()) return
    onRegister({
      name: newName.trim(),
      email: newEmail.trim(),
      phone: newPhone.trim(),
      shippingAddress: newAddress.trim() || "Manila, Philippines",
    })
    setCreating(false)
    setNewName("")
    setNewEmail("")
    setNewPhone("")
    setNewAddress("")
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
      <div className="space-y-4">
        <Card>
          <div className="flex items-center gap-3">
            <img
              src={`${ASSETS_BASE}/${activeCustomer.avatar}`}
              className="size-12 rounded-full object-cover"
              alt={activeCustomer.name}
            />
            <div>
              <h1 className="text-base font-bold">{activeCustomer.name}</h1>
              <p className="text-[10px] text-[#777]">
                {activeCustomer.email} · {activeCustomer.tier} Member
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-lg bg-[#f2f2f1] p-3">
            <div className="flex justify-between text-[10px]">
              <span>LIFETIME SPEND</span>
              <b className="text-[#006b47]">
                {formatMoney(activeCustomer.totalSpend, currencySymbol)}
              </b>
            </div>
            <p className="mt-1 text-[9px] text-[#777]">
              Member since {activeCustomer.memberSince} · {myOrders.length} total
              order{myOrders.length === 1 ? "" : "s"}
            </p>
          </div>

          <hr className="my-4 border-[#e2e2df]" />
          <p className="label">SWITCH CUSTOMER PROFILE (DEMO)</p>
          <select
            className="input"
            value={activeCustomer.id}
            onChange={(e) => onSelectCustomer(e.target.value)}
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.tier})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setCreating(!creating)}
            className="secondary mt-3 w-full text-[10px]"
          >
            {creating ? "Cancel" : "+ Create New Customer Account"}
          </button>
        </Card>

        {creating && (
          <Card>
            <h2 className="mb-3 text-xs font-bold">Register New Account</h2>
            <form onSubmit={handleCreate}>
              <Field label="FULL NAME">
                <input
                  className="input"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </Field>
              <Field label="EMAIL">
                <input
                  className="input"
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                />
              </Field>
              <Field label="PHONE">
                <input
                  className="input"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                />
              </Field>
              <Field label="SHIPPING ADDRESS">
                <input
                  className="input"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                />
              </Field>
              <button type="submit" className="primary w-full">
                Create Account
              </button>
            </form>
          </Card>
        )}
      </div>

      <Card>
        <h2 className="mb-4 text-sm font-bold">
          Shipping & Tailoring Preferences
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="PREFERRED SIZE">
            <select
              className="input"
              value={sizePref}
              onChange={(e) => setSizePref(e.target.value)}
            >
              <option>XS (44)</option>
              <option>S (46)</option>
              <option>M (48)</option>
              <option>L (50)</option>
              <option>XL (52)</option>
            </select>
          </Field>
          <Field label="FIT PREFERENCE">
            <select
              className="input"
              value={fitPref}
              onChange={(e) => setFitPref(e.target.value)}
            >
              <option>Slim / Tailored</option>
              <option>Tailored Classic</option>
              <option>Relaxed / Boxy</option>
              <option>Structured Regular</option>
            </select>
          </Field>
        </div>
        <Field label="MOBILE PHONE">
          <input
            className="input"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        <Field label="DEFAULT SHIPPING ADDRESS">
          <input
            className="input"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Field>
        <button
          type="button"
          className="primary"
          onClick={() =>
            onUpdateProfile({
              shippingAddress: address,
              phone,
              sizePref,
              fitPref,
            })
          }
        >
          Save Preferences
        </button>
      </Card>
    </div>
  )
}
