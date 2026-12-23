'use client'

import Image, { type ImageProps } from 'next/image'
import Link from 'next/link'
import { type Product } from '@/lib/catalog'
import { type Cart as Bag, type CartLine, cartKey, readCart, setCartVariant } from '@/lib/cart'
type AddToCart = (product: Product, quantity?: number, size?: string, color?: string) => void
import { CatalogProvider, useCatalog } from '@/lib/catalog-context'
import { DemoPayment } from '@/components/DemoPayment'
import { OrderTracking } from '@/components/OrderTracking'
import { FormEvent, useEffect, useMemo, useState } from 'react'

function StoreImage(props: Omit<ImageProps, 'width' | 'height'>) {
  return <Image width={1200} height={1400} {...props} />
}

function ProfileIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8">
      <circle cx="12" cy="8" r="3.25" />
      <path d="M5.75 19c.65-3.35 3.02-5.25 6.25-5.25s5.6 1.9 6.25 5.25" strokeLinecap="round" />
    </svg>
  )
}

type Page =
  | 'home'
  | 'shop'
  | 'product'
  | 'wishlist'
  | 'cart'
  | 'checkout'
  | 'tracking'
  | 'about'
  | 'contact'
  | 'account'
  | 'access'
  | 'admin'

type CustomerOrder = {
  id: string
  placed: string
  status: 'Pending' | 'Processing' | 'Shipped' | 'Delivered' | 'Voided'
  total: number
  items: { productId: string | number; quantity: number; size: string; color: string; sku: string; name: string }[]
  arrival: string
  paymentMethod: string
}

const productColorImages: Record<string, Record<string, string>> = {
  1: { Ivory: '/assets/linen-ivory.jpg', Sand: '/assets/linen-sand.jpg', Sage: '/assets/linen-sage.jpg' },
  2: { Chestnut: '/assets/shearling-chestnut.jpg', Espresso: '/assets/shearling-espresso.jpg', Black: '/assets/shearling-black.jpg' },
  3: { Indigo: '/assets/workwear-indigo.jpg', 'Washed black': '/assets/workwear-washed-black.jpg', Ecru: '/assets/workwear-ecru.jpg' },
  4: { Sage: '/assets/hoodie-sage.jpg', Oat: '/assets/hoodie-oat.jpg', Charcoal: '/assets/hoodie-charcoal.jpg' },
  5: { Black: '/assets/dress-black.jpg', Pearl: '/assets/dress-pearl.jpg', Burgundy: '/assets/dress-burgundy.jpg' },
  6: { Oat: '/assets/romper-oat.jpg', Chalk: '/assets/romper-chalk.jpg', Sky: '/assets/romper-sky.jpg' },
  7: { Cream: '/assets/overshirt-cream.jpg', Stone: '/assets/overshirt-stone.jpg', Navy: '/assets/overshirt-navy.jpg' },
  8: { Sage: '/assets/baby-set-sage.jpg', Oat: '/assets/baby-set-oat.jpg', Rose: '/assets/baby-set-rose.jpg' },
}

const colorFilters = [
  { name: 'Black', hex: '#151816', match: ['Black', 'Charcoal', 'Washed black'] },
  { name: 'Ivory', hex: '#f2efe7', match: ['Ivory', 'Cream', 'Chalk', 'Pearl', 'Oat', 'Ecru'] },
  { name: 'Green', hex: '#66705a', match: ['Sage'] },
  { name: 'Navy', hex: '#27344a', match: ['Navy', 'Indigo', 'Sky'] },
  { name: 'Tan', hex: '#a58a70', match: ['Sand', 'Stone', 'Chestnut', 'Espresso'] },
  { name: 'Burgundy', hex: '#7a3131', match: ['Burgundy', 'Rose'] },
]

const money = (value: number) => `₱${value.toLocaleString('en-PH')}`

function readStored<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined') return fallback
    const value = window.localStorage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch {
    return fallback
  }
}

export default function App() {
  return <CatalogProvider><Storefront /></CatalogProvider>
}

function Storefront() {
  const products = useCatalog()
  const [page, setPage] = useState<Page>('home')
  const [depth, setDepth] = useState(0)
  const [cart, setCart] = useState<Bag>(() => readCart(readStored('krahila-cart-v2', readStored('krahila-cart', {}))))
  const [wishlist, setWishlist] = useState<(string | number)[]>(() => readStored('krahila-wishlist', [1, 2, 3, 4]))
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [ordersMessage, setOrdersMessage] = useState('')
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [ordersCheckedAt, setOrdersCheckedAt] = useState('')
  const [ordersRefresh, setOrdersRefresh] = useState(0)
  const [selectedId, setSelectedId] = useState(products[0].id)
  const selected = products.find(product => product.id === selectedId) || products[0]
  const [searchOpen, setSearchOpen] = useState(false)
  const [toast, setToast] = useState('')

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }
  const navigate = (next: Page, productId?: string | number) => {
    setSearchOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (next === page && (next !== 'product' || productId === undefined || productId === selected.id)) return
    window.history.pushState({ ...window.history.state, krahila: true, page: next, productId: productId ?? selected.id, depth: depth + 1 }, '')
    setDepth(depth + 1)
    setPage(next)
  }
  const goBack = () => {
    if (depth > 0) window.history.back()
    else navigate('home')
  }
  useEffect(() => {
    if (!window.history.state?.krahila) window.history.replaceState({ ...window.history.state, krahila: true, page: 'home', depth: 0 }, '')
    const onPop = (event: PopStateEvent) => {
      const state = event.state as { krahila?: boolean; page?: Page; productId?: string | number; depth?: number } | null
      if (state?.krahila && state.page) {
        const found = state.productId ? products.find((item) => item.id === state.productId) : undefined
        if (found) setSelectedId(found.id)
        setPage(state.page)
        setDepth(state.depth ?? 0)
      } else {
        setPage('home')
        setDepth(0)
      }
      setSearchOpen(false)
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [products])
  const addToCart: AddToCart = (product, quantity = 1, size, color) => {
    if (!size || !color) { openProduct(product); notify('Choose a size and color before adding this piece.'); return }
    const line: CartLine = { productId: String(product.id), size, color, quantity }
    const stock = (product.variants || []).filter(item => item.size === size && item.color === color).reduce((sum, item) => sum + item.qty, 0)
    const key = cartKey(line)
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity + (cart[key]?.quantity || 0) > Math.min(stock, 100)) { notify('Choose a quantity within the available stock.'); return }
    setCart(current => ({ ...current, [key]: { ...line, quantity: quantity + (current[key]?.quantity || 0) } }))
    notify(`${product.name} · ${size} · ${color} added to your bag`)
  }
  const openProduct = (product: Product) => {
    setSelectedId(product.id)
    navigate('product', product.id)
  }
  const cartCount = Object.values(cart).reduce((total, line) => total + line.quantity, 0)
  useEffect(() => window.localStorage.setItem('krahila-cart-v2', JSON.stringify(cart)), [cart])
  useEffect(() => window.localStorage.setItem('krahila-wishlist', JSON.stringify(wishlist)), [wishlist])
  useEffect(() => {
    if (!['account', 'tracking', 'checkout'].includes(page)) return
    let cancelled = false
    let pending = false
    async function loadOrders() {
      if (pending) return
      pending = true
      setOrdersLoading(true)
      try {
        const response = await fetch('/api/orders', { cache: 'no-store' })
        const result = await response.json()
        if (!response.ok) {
          if (response.status === 401 && !cancelled) setOrders([])
          throw new Error(result.error || 'Unable to load orders.')
        }
        if (!cancelled) {
          setOrders(result.orders)
          setOrdersMessage('')
          setOrdersCheckedAt(new Date().toLocaleTimeString())
        }
      } catch (error) {
        if (!cancelled) setOrdersMessage(error instanceof Error ? error.message : 'Unable to load orders.')
      } finally {
        pending = false
        if (!cancelled) setOrdersLoading(false)
      }
    }
    const refreshWhenVisible = () => { if (!document.hidden) void loadOrders() }
    void loadOrders()
    const timer = window.setInterval(refreshWhenVisible, 15000)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [page, ordersRefresh])

  return (
    <div className="app-shell">
      {page === 'admin' ? (
        <Admin onStore={() => navigate('home')} notify={notify} />
      ) : (
        <>
          <Header page={page} cartCount={cartCount} wishlistCount={wishlist.length} navigate={navigate} openSearch={() => setSearchOpen(true)} />
          <main>
            {page !== 'home' && <div className="back-bar"><button className="back-button" onClick={goBack}>← Back</button></div>}
            {page === 'home' && <Home navigate={navigate} openProduct={openProduct} notify={notify} />}
            {page === 'shop' && <Shop openProduct={openProduct} addToCart={addToCart} />}
            {page === 'product' && (
              <ProductDetail
                key={selected.id + selected.image}
                product={selected}
                addToCart={addToCart}
                isSaved={wishlist.includes(selected.id)}
                toggleSaved={() => {
                  setWishlist((current) => current.includes(selected.id) ? current.filter((id) => id !== selected.id) : [...current, selected.id])
                  notify(wishlist.includes(selected.id) ? 'Removed from saved items' : 'Saved to your wishlist')
                }}
              />
            )}
            {page === 'wishlist' && (
              <Wishlist
                ids={wishlist}
                openProduct={openProduct}
                addToCart={addToCart}
                remove={(id) => setWishlist((current) => current.filter((item) => item !== id))}
                notify={notify}
              />
            )}
            {page === 'cart' && <Cart cart={cart} setCart={setCart} navigate={navigate} moveToWishlist={(id) => setWishlist((current) => current.includes(id) ? current : [...current, id])} notify={notify} />}
            {ordersMessage && ['account', 'checkout'].includes(page) && <p role="status" className="section">{ordersMessage} <Link href="/account">Open your account</Link></p>}
            {page === 'checkout' && <Checkout cart={cart} setCart={setCart} navigate={navigate} notify={notify} placeOrder={(order) => setOrders((current) => [order, ...current.filter(item => item.id !== order.id)])} />}
            {page === 'tracking' && <OrderTracking orders={orders} loading={ordersLoading} error={ordersMessage} checkedAt={ordersCheckedAt} onRefresh={() => setOrdersRefresh(current => current + 1)} />}
            {page === 'about' && <About navigate={navigate} />}
            {page === 'contact' && <Contact notify={notify} />}
            {page === 'account' && <Account orders={orders} wishlistCount={wishlist.length} navigate={navigate} notify={notify} />}
            {page === 'access' && <CustomerAccess navigate={navigate} notify={notify} />}
          </main>
          <Footer navigate={navigate} notify={notify} />
        </>
      )}
      {searchOpen && <SearchModal close={() => setSearchOpen(false)} openProduct={openProduct} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

function Header({ page, cartCount, wishlistCount, navigate, openSearch }: { page: Page; cartCount: number; wishlistCount: number; navigate: (page: Page) => void; openSearch: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const link = (label: string, target: Page) => (
    <button className={page === target ? 'nav-active' : ''} onClick={() => { navigate(target); setMenuOpen(false) }}>{label}</button>
  )
  return (
    <header>
      <div className="announcement">
        <span>Complimentary shipping on orders over ₱2,500</span>
        <div><button onClick={() => navigate('tracking')}>Track Order</button><i>·</i><button onClick={() => navigate('contact')}>Customer Care</button><i>·</i><span>PHP / EN</span></div>
      </div>
      <div className="navigation">
        <button className="brand" onClick={() => navigate('home')}>KRAHILA <span>/</span> CLOTHING LINE</button>
        <div className="mobile-actions">
          <Link className="grid h-9 w-9 place-items-center rounded-full border border-[#cbd2ce] text-[#176b4a]" href="/account" aria-label="Open customer profile">
            <ProfileIcon />
          </Link>
          <button onClick={() => navigate('wishlist')} aria-label={`Wishlist with ${wishlistCount} saved items`}>♡ {wishlistCount}</button>
          <button onClick={() => navigate('cart')} aria-label={`Cart with ${cartCount} items`}>BAG {cartCount}</button>
        </div>
        <button className="menu-toggle" aria-label="Toggle navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? 'CLOSE' : 'MENU'}</button>
        <nav className={menuOpen ? 'nav-open' : ''}>
          {link('Home', 'home')}{link('Shop', 'shop')}{link('Collections', 'shop')}{link('New Arrivals', 'shop')}{link('Best Sellers', 'shop')}{link('About Us', 'about')}{link('Contact', 'contact')}
        </nav>
        <div className="nav-actions">
          <button onClick={openSearch}>SEARCH</button><span>·</span>
          <button onClick={() => navigate('wishlist')}>WISHLIST ({wishlistCount})</button><span>·</span>
          <button onClick={() => navigate('cart')}>CART ({cartCount})</button><span>·</span>
          <Link
            className="flex items-center gap-2 rounded-full bg-[#176b4a] px-3.5 py-2.5 text-[11px] font-semibold text-white transition hover:bg-[#0f4f37]"
            href="/account"
            aria-label="Open customer profile"
          >
            <ProfileIcon />
            <span>PROFILE</span>
          </Link>
        </div>
      </div>
    </header>
  )
}

function Home({ navigate, openProduct, notify }: { navigate: (page: Page) => void; openProduct: (product: Product) => void; notify: (message: string) => void }) {
  const products = useCatalog()
  return (
    <>
      <section className="hero">
        <StoreImage src="/assets/82131.png" alt="Krahila model in a relaxed neutral outfit" priority />
        <div className="hero-scrim" />
        <div className="hero-content">
          <span className="pill light">The October Edit · 2026</span>
          <div>
            <h1>KRAHILA<br />CLOTHING LINE</h1>
            <h2>Style that represents you.</h2>
            <p>Considered silhouettes, effortless layers, and elevated staples made for how you move through every day.</p>
            <div className="button-row">
              <button className="button primary" onClick={() => navigate('shop')}>Shop Now <span>→</span></button>
              <button className="button secondary" onClick={() => document.querySelector('#edit')?.scrollIntoView({ behavior: 'smooth' })}>Explore the edit</button>
              <button className="button hero-account-button" onClick={() => window.location.assign('/account')}>Create an account</button>
            </div>
          </div>
          <div className="hero-bottom"><span className="slide-line" /><span /><span /><small>SCROLL TO EXPLORE ↓</small></div>
        </div>
      </section>
      <section className="section" id="edit">
        <SectionHeading eyebrow="Shop by wardrobe" title="Find your form" copy="Versatile pieces built to be worn your way, season after season." action="View all categories" onAction={() => navigate('shop')} />
        <div className="category-grid">
          {[
            ['Tops edit', 'Tops', '/assets/59378.png'],
            ['Everyday layers', 'Outerwear', '/assets/97a62.png'],
            ['Grounded movement', 'Bottoms', '/assets/95694.png'],
          ].map(([tag, title, image]) => (
            <button className="category-card" key={title} onClick={() => navigate('shop')}>
              <StoreImage src={image} alt={`${title} collection`} />
              <span className="pill light">{tag}</span>
              <strong>{title}</strong><b>↗</b>
            </button>
          ))}
        </div>
      </section>
      <section className="collection-feature">
        <div className="collection-image"><StoreImage src="/assets/6599d.png" alt="The Form Study tailored collection" /></div>
        <div className="collection-copy">
          <span className="eyebrow">Krahila collection 02</span>
          <h2>The Form Study</h2>
          <p>Clean structure meets soft utility. A study in proportion, restraint, and the confidence of a considered silhouette.</p>
          <button className="button primary" onClick={() => navigate('shop')}>Discover the collection →</button>
          <div className="mini-stat"><b>12</b><span>new pieces<br />designed to layer</span></div>
        </div>
      </section>
      <section className="section">
        <SectionHeading eyebrow="New this week" title="Fresh forms, considered details" copy="New arrivals designed to live naturally alongside the pieces you already love." action="Shop new arrivals" onAction={() => navigate('shop')} />
        <ProductGrid items={products.slice(0, 4)} openProduct={openProduct} />
      </section>
      <section className="offer">
        <StoreImage src="/assets/c097e.png" alt="Krahila neutral wardrobe pieces" />
        <div><span className="eyebrow pale">Private offer</span><h2>Your first Krahila piece,<br />10% considered.</h2><p>Join Krahila Notes for private edits, early access, and 10% off your first order.</p><button className="button light-button" onClick={() => document.querySelector('#newsletter-email')?.scrollIntoView({ behavior: 'smooth' })}>Unlock 10% off</button></div>
      </section>
      <section className="section">
        <SectionHeading eyebrow="Most loved" title="Best sellers, always in rotation" copy="The pieces our community reaches for again and again." action="View best sellers" onAction={() => navigate('shop')} />
        <ProductGrid items={products.slice(2, 6)} openProduct={openProduct} />
      </section>
      <section className="seasonal">
        <StoreImage src="/assets/8623d.png" alt="Models wearing the Rain Form seasonal collection" />
        <div><span className="pill light">Seasonal story · Rain/Form</span><h2>Layers for a city in motion.</h2><p>Weather-ready outerwear, breathable knits, and grounded neutrals made for the season ahead.</p><button className="button light-button" onClick={() => navigate('shop')}>Explore the seasonal edit</button></div>
      </section>
      <section className="section community">
        <SectionHeading eyebrow="Krahila community" title="Worn your way" copy="Real notes from people building wardrobes around confidence and ease." />
        <div className="quotes">
          {[
            ['“The linen shirt sits beautifully and still feels easy after an entire workday.”', 'Mika R.', 'Quezon City'],
            ['“Finally, local denim with the right weight, length, and an actually considered fit.”', 'Theo A.', 'Makati'],
            ['“The packaging, delivery updates, and fabric quality all feel genuinely premium.”', 'Camille S.', 'Cebu City'],
          ].map(([quote, name, city]) => <article key={name}><div className="stars">★★★★★</div><blockquote>{quote}</blockquote><b>{name}</b><small>{city} · Verified buyer</small></article>)}
        </div>
        <button className="text-link center-link" onClick={() => notify('Thank you. Reviews will open in a future update.')}>Read more community stories →</button>
      </section>
    </>
  )
}

function SectionHeading({ eyebrow, title, copy, action, onAction }: { eyebrow: string; title: string; copy: string; action?: string; onAction?: () => void }) {
  return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{copy}</p></div>{action && <button className="text-link" onClick={onAction}>{action} →</button>}</div>
}

function ProductGrid({ items, openProduct }: { items: Product[]; openProduct: (product: Product) => void }) {
  return <div className="product-grid">{items.map((product) => <ProductCard key={product.id} product={product} openProduct={openProduct} />)}</div>
}

function ProductCard({ product, openProduct, action }: { product: Product; openProduct: (product: Product) => void; action?: React.ReactNode }) {
  return <article className="product-card"><button className="product-click" onClick={() => openProduct(product)}><div className="product-image"><StoreImage src={product.image} alt={product.name} />{product.badge && <span className={`pill ${product.badge === 'Sale' ? 'sale' : 'light'}`}>{product.badge}</span>}</div><div className="product-info"><small>{product.audience} · {product.category} · ★ {product.rating} ({product.reviewCount})</small><h3>{product.name}</h3><p>{money(product.price)} <span>· {product.colors}</span></p></div></button>{action}</article>
}

function Shop({ openProduct, addToCart }: { openProduct: (product: Product) => void; addToCart: AddToCart }) {
  const products = useCatalog()
  const lowestPrice = Math.min(...products.map((product) => product.price))
  const highestPrice = Math.max(...products.map((product) => product.price))
  const [query, setQuery] = useState('')
  const [audience, setAudience] = useState('All')
  const [category, setCategory] = useState('All')
  const [sort, setSort] = useState('Featured')
  const [minPrice, setMinPrice] = useState(lowestPrice)
  const [maxPrice, setMaxPrice] = useState(highestPrice)
  useEffect(() => { setMinPrice(lowestPrice); setMaxPrice(highestPrice) }, [lowestPrice, highestPrice])
  const [selectedColors, setSelectedColors] = useState<string[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const toggleColor = (name: string) => setSelectedColors((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name])
  const clearFilters = () => {
    setQuery('')
    setAudience('All')
    setCategory('All')
    setMinPrice(lowestPrice)
    setMaxPrice(highestPrice)
    setSelectedColors([])
  }
  const filtered = useMemo(() => {
    let result = products.filter((product) =>
      (audience === 'All' || product.audience === audience)
      &&
      (category === 'All' || product.category === category)
      && product.name.toLowerCase().includes(query.toLowerCase())
      && product.price >= minPrice
      && product.price <= maxPrice
      && (selectedColors.length === 0 || product.colors.split(' · ').some((colorName) => colorFilters.some((family) => selectedColors.includes(family.name) && family.match.includes(colorName))))
    )
    if (sort === 'Price: Low to high') result = [...result].sort((a, b) => a.price - b.price)
    if (sort === 'Price: High to low') result = [...result].sort((a, b) => b.price - a.price)
    return result
  }, [products, query, audience, category, sort, minPrice, maxPrice, selectedColors])
  return <>
    <section className="page-intro"><span>Home / Shop / All products</span><b className="eyebrow">The full wardrobe</b><h1>Pieces that move the way you do.</h1><p>Thoughtful proportions, versatile layers, and lasting materials—made to mix, repeat, and make your own.</p></section>
    <section className="catalog section">
      <div className="catalog-toolbar"><label className="search-field"><span>⌕</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products, categories, or materials" /></label><span>{filtered.length} pieces</span><button className="filter-toggle" onClick={() => setFiltersOpen((open) => !open)}>{filtersOpen ? 'Hide filters' : 'Filters'}</button><select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort products"><option>Featured</option><option>Price: Low to high</option><option>Price: High to low</option></select></div>
      <div className="catalog-layout">
        <aside className={`filters${filtersOpen ? ' open' : ''}`}><div><b>Filters</b><button onClick={clearFilters}>Clear all</button></div><h3>Category</h3>{['All', 'Female', 'Male', 'Teenager', 'Baby'].map((item) => <label key={item}><input type="radio" name="audience" checked={audience === item} onChange={() => setAudience(item)} /> {item}</label>)}<h3>Product type</h3>{['All', ...new Set(products.map(product => product.category))].map((item) => <label key={item}><input type="radio" name="category" checked={category === item} onChange={() => setCategory(item)} /> {item}</label>)}<div className="price-filter"><h3>Price range</h3><div className="price-values"><span>{money(minPrice)}</span><span>{money(maxPrice)}</span></div><label><span>Minimum price</span><input type="range" min={lowestPrice} max={highestPrice} step="100" value={minPrice} onChange={(e) => setMinPrice(Math.min(Number(e.target.value), maxPrice))} /></label><label><span>Maximum price</span><input type="range" min={lowestPrice} max={highestPrice} step="100" value={maxPrice} onChange={(e) => setMaxPrice(Math.max(Number(e.target.value), minPrice))} /></label></div><h3>Color</h3><div className="swatches">{colorFilters.map((family) => <button key={family.name} className={selectedColors.includes(family.name) ? 'selected' : ''} aria-label={`Filter by ${family.name}`} aria-pressed={selectedColors.includes(family.name)} title={family.name} style={{ background: family.hex }} onClick={() => toggleColor(family.name)} />)}</div></aside>
        <div className="catalog-results">{filtered.length ? <div className="product-grid shop-grid">{filtered.map((product) => <ProductCard key={product.id} product={product} openProduct={openProduct} action={<button className="quick-add" onClick={() => addToCart(product)}>Quick add</button>} />)}</div> : <div className="empty"><h2>No pieces found</h2><p>Try another search or clear your filters.</p><button className="button primary" onClick={clearFilters}>Clear filters</button></div>}</div>
      </div>
    </section>
  </>
}

function ProductDetail({ product, addToCart, isSaved, toggleSaved }: { product: Product; addToCart: AddToCart; isSaved: boolean; toggleSaved: () => void }) {
  const colorChoices = product.colors.split(' · ')
  const availableSizes = product.sizes || []
  const colorPalette: Record<string, string> = {
    Black: '#242625', Burgundy: '#743f46', Chalk: '#f2f0e8', Charcoal: '#555957',
    Chestnut: '#714b35', Cream: '#e8dfcf', Ecru: '#d8ccb8', Espresso: '#49362c',
    Indigo: '#273a56', Ivory: '#eee9dd', Navy: '#293746', Oat: '#d9cdb9',
    Pearl: '#d9d7d0', Rose: '#c79d9d', Sage: '#829078', Sand: '#c8b79f',
    Sky: '#a9c2d2', Stone: '#a79f92', White: '#f8f8f4', 'Washed black': '#4b4d4c',
  }
  const [size, setSize] = useState(availableSizes[Math.min(2, availableSizes.length - 1)])
  const [color, setColor] = useState(colorChoices[0])
  const [quantity, setQuantity] = useState(1)
  const [image, setImage] = useState(product.image)
  const stock = (product.variants || []).filter(item => item.size === size && item.color === color).reduce((sum, item) => sum + item.qty, 0)
  const colorImage = (item: string) => productColorImages[product.id]?.[item] ?? product.image
  const imageChoices = product.images?.length
    ? product.images.map((src, index) => ({ color: `Picture ${index + 1}`, src }))
    : colorChoices.map((item) => ({ color: item, src: colorImage(item) }))
  return <section className="product-page section">
    <div className="breadcrumbs">Home / Shop / {product.audience} / {product.category} / {product.name}</div>
    <div className="product-overview">
      <div className="gallery"><div className="gallery-main"><StoreImage src={image} alt={`${product.name} in ${color}`} /><span className="pill sale">Limited price</span></div><div className="thumbnails">{imageChoices.map((choice) => <button className={choice.src === image ? 'selected' : ''} key={choice.color} onClick={() => { if (colorChoices.includes(choice.color)) setColor(choice.color); setImage(choice.src) }}><StoreImage src={choice.src} alt={`${product.name} in ${choice.color}`} /></button>)}</div></div>
      <div className="purchase-panel"><div><span className="eyebrow">{product.audience} · {product.category}</span><span className="rating">★ {product.rating} ({product.reviewCount} reviews)</span></div><h1>{product.name}</h1><p className="lead">{product.description || 'A considered everyday layer with a clean structure and comfortable movement.'}</p><div className="price">{money(product.price)} <del>{money(product.price + 700)}</del><span className="pill sale">Save ₱700</span></div>
        <div className="payment-note">Pay in 3 interest-free installments with GCash.</div>
        <fieldset><legend>Color <span>{color}</span></legend><div className="color-options">{colorChoices.map((item) => <button key={item} className={color === item ? 'selected' : ''} aria-label={`Select ${item}`} style={{ background: colorPalette[item] || '#8a8a82' }} onClick={() => { setColor(item); setImage(colorImage(item)) }} />)}</div></fieldset>
        <fieldset><legend>Size <button onClick={() => window.alert(product.audience === 'Baby' ? 'Baby size guide: choose by age. For the best fit, check the child’s height and weight.' : 'Size guide: XS 32–34, S 34–36, M 36–38, L 38–40, XL 40–42')}>Size guide</button></legend><div className="size-options" style={{ gridTemplateColumns: `repeat(${availableSizes.length}, 1fr)` }}>{availableSizes.map((item) => <button className={size === item ? 'selected' : ''} onClick={() => setSize(item)} key={item}>{item}</button>)}</div></fieldset>
        <div className="stock">{stock > 0 ? `● ${stock} available in ${size} / ${color}` : 'Out of stock in this size and color'}</div>
        <div className="buy-row"><div className="quantity"><button onClick={() => setQuantity(Math.max(1, quantity - 1))}>−</button><span>{quantity}</span><button onClick={() => setQuantity(Math.min(100, quantity + 1))}>+</button></div><button className="button primary" disabled={!size || !color || quantity > stock} onClick={() => addToCart(product, quantity, size, color)}>Add to bag · {money(product.price * quantity)}</button></div>
        <button className={`save-button ${isSaved ? 'saved' : ''}`} onClick={toggleSaved}>{isSaved ? '♥ Saved to your wishlist' : '♡ Save to wishlist'}</button>
        <div className="benefits"><p><b>Complimentary delivery</b><span>On orders over ₱2,500</span></p><p><b>Easy returns</b><span>Within 14 days of delivery</span></p><p><b>Secure checkout</b><span>GCash, cards, and COD</span></p></div>
        <article className="product-review"><div><span className="stars" aria-label={`${product.rating} out of 5 stars`}>★★★★★</span><b>Verified purchase</b></div><blockquote>“{product.review.quote}”</blockquote><p><b>{product.review.author}</b><span>{product.review.location}</span></p></article>
      </div>
    </div>
  </section>
}

function Wishlist({ ids, openProduct, addToCart, remove, notify }: { ids: (string | number)[]; openProduct: (product: Product) => void; addToCart: AddToCart; remove: (id: string | number) => void; notify: (message: string) => void }) {
  const products = useCatalog()
  const saved = products.filter((product) => ids.includes(product.id))
  return <><section className="page-intro compact"><b className="eyebrow">Your edit</b><h1>Saved pieces</h1><p>Keep an eye on the pieces that feel like you. We’ll let you know when stock is moving.</p><div className="intro-actions"><button className="button secondary" onClick={() => { navigator.clipboard?.writeText(window.location.href); notify('Wishlist link copied') }}>Share wishlist</button><button className="button primary" onClick={() => { if (saved[0]) openProduct(saved[0]); notify('Choose size and color for each saved piece.') }}>Choose options</button></div></section><section className="section"><div className="product-grid">{saved.map((product) => <ProductCard key={product.id} product={product} openProduct={openProduct} action={<div className="saved-actions"><button onClick={() => addToCart(product)}>Add to bag</button><button aria-label={`Remove ${product.name}`} onClick={() => remove(product.id)}>Remove</button></div>} />)}</div>{!saved.length && <div className="empty"><h2>Your wishlist is ready for you</h2><p>Save pieces from the shop and they’ll appear here.</p></div>}</section></>
}

function Cart({ cart, setCart, navigate, moveToWishlist, notify }: { cart: Bag; setCart: React.Dispatch<React.SetStateAction<Bag>>; navigate: (page: Page) => void; moveToWishlist: (id: string | number) => void; notify: (message: string) => void }) {
  const products = useCatalog()
  const items = Object.entries(cart).map(([key, line]) => ({ key, line, product: products.find(product => String(product.id) === line.productId) }))
  const subtotal = items.reduce((sum, { product, line }) => sum + (product?.price || 0) * line.quantity, 0)
  const update = (key: string, patch: Partial<CartLine>) => setCart(current => setCartVariant(current, key, patch))
  const valid = items.length > 0 && items.every(({ product, line }) => product && line.size && line.color && (product.variants || []).filter(item => item.size === line.size && item.color === line.color).reduce((sum, item) => sum + item.qty, 0) >= line.quantity)
  return <section className="section cart-page"><div className="cart-heading"><div><span className="eyebrow">Your selection</span><h1>Shopping bag</h1><p>{items.length} selected variants.</p></div><button className="text-link" onClick={() => navigate('shop')}>Continue shopping →</button></div>
    <div className="cart-layout"><div className="cart-items">{items.map(({ key, product, line }) => <article key={key}>
      {product && <StoreImage src={product.image} alt={product.name} />}<div><small>{product?.category}</small><h3>{product?.name || 'Product no longer available'}</h3>
      <label>Size<select aria-label={`Size for ${product?.name || line.productId}`} value={line.size} onChange={event => update(key, { size: event.target.value })}><option value="">Choose size</option>{(product?.sizes || []).map(size => <option key={size}>{size}</option>)}</select></label>
      <label>Color<select aria-label={`Color for ${product?.name || line.productId}`} value={line.color} onChange={event => update(key, { color: event.target.value })}><option value="">Choose color</option>{(product?.colors.split(' · ') || []).map(color => <option key={color}>{color}</option>)}</select></label>
      <div className="cart-item-actions"><button onClick={() => { moveToWishlist(product?.id || line.productId); update(key, { quantity: 0 }); notify('Piece moved to your wishlist') }}>Move to wishlist</button><button onClick={() => update(key, { quantity: 0 })}>Remove</button></div></div>
      <div className="quantity"><button aria-label={`Decrease ${product?.name || line.productId}`} onClick={() => update(key, { quantity: line.quantity - 1 })}>−</button><span>{line.quantity}</span><button aria-label={`Increase ${product?.name || line.productId}`} disabled={line.quantity >= 100} onClick={() => update(key, { quantity: line.quantity + 1 })}>+</button></div><b>{money((product?.price || 0) * line.quantity)}</b>
    </article>)}</div>
      <aside className="summary"><h2>Order summary</h2><p><span>Subtotal</span><b>{money(subtotal)}</b></p><p><span>Delivery</span><b>{subtotal >= 2500 ? 'Complimentary' : money(180)}</b></p><p className="total"><span>Total</span><b>{money(subtotal + (subtotal >= 2500 ? 0 : 180))}</b></p>{!valid && items.length > 0 && <p role="alert">Choose an available size, color and quantity for every piece before checkout.</p>}<button className="button primary" disabled={!valid} onClick={() => navigate('checkout')}>Secure checkout →</button><small>GCash · Visa · Mastercard · COD</small></aside>
    </div>
  </section>
}

function Checkout({ cart, setCart, navigate, placeOrder }: { cart: Bag; setCart: React.Dispatch<React.SetStateAction<Bag>>; navigate: (page: Page) => void; notify: (message: string) => void; placeOrder: (order: CustomerOrder) => void }) {
  const products = useCatalog()
  const [confirmed, setConfirmed] = useState<CustomerOrder | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [requestId, setRequestId] = useState('')
  const [paymentFields, setPaymentFields] = useState<FormData | null>(null)
  const items = Object.values(cart).map(line => ({ ...line, product: products.find(product => String(product.id) === line.productId) }))
  const total = items.reduce((sum, line) => sum + (line.product?.price || 0) * line.quantity, 0)
  const valid = items.length > 0 && items.every(line => line.product && line.size && line.color)
  const delivery = total >= 2500 ? 0 : 180

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || paymentFields) return
    setError('')
    setPaymentFields(new FormData(event.currentTarget))
  }

  async function saveOrder(fields: FormData) {
    if (saving) return
    let id = requestId
    try {
      id ||= window.sessionStorage.getItem('krahila-pending-order') || ''
    } catch { /* The current checkout still retains its reference in memory. */ }
    id ||= crypto.randomUUID()
    try {
      window.sessionStorage.setItem('krahila-pending-order', id)
    } catch { /* Storage can be unavailable in private browsing. */ }
    setRequestId(id)
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: id,
          items: items.map(({ productId, size, color, quantity }) => ({ productId, size, color, quantity })),
          firstName: fields.get('firstName'), lastName: fields.get('lastName'),
          phone: fields.get('phone'), street: fields.get('street'),
          city: fields.get('city'), postalCode: fields.get('postalCode'),
          payment: fields.get('payment'),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to confirm your order.')
      placeOrder(result.order)
      setConfirmed(result.order)
      try {
        window.sessionStorage.removeItem('krahila-pending-order')
      } catch { /* The saved order remains confirmed. */ }
      setCart({})
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to confirm your order.')
    } finally {
      setSaving(false)
    }
  }

  if (confirmed) return <section className="confirmation section">
    <span className="success-mark">✓</span><h1>Order confirmed</h1>
    <p>Order <b>{confirmed.id}</b> is saved. Total {money(confirmed.total)}.</p>
    <p>Payment method {confirmed.paymentMethod}. The payment was simulated and no money was charged.</p>
    <div className="button-row"><button className="button primary" onClick={() => navigate('tracking')}>View order status</button><button className="button secondary" onClick={() => navigate('home')}>Return home</button></div>
  </section>

  return <section className="checkout section">
    <div className="checkout-head"><h1>Complete your order</h1><p>Sign in to your account before placing an order.</p><Link href="/account">Open your account</Link></div>
    <form onSubmit={submit}>
      <fieldset disabled={saving || !valid} className="checkout-form">
        <h2>Contact & delivery</h2>
        <div className="form-grid">
          <label>First name<input name="firstName" required maxLength={80} /></label>
          <label>Last name<input name="lastName" required maxLength={80} /></label>
          <label>Mobile number<input name="phone" required type="tel" maxLength={40} /></label>
          <label className="wide">Street address<input name="street" required maxLength={200} /></label>
          <label>City<input name="city" required maxLength={80} /></label>
          <label>Postal code<input name="postalCode" required maxLength={20} /></label>
        </div>
        <h2>Payment method</h2>
        <div className="payment-options">{['GCash', 'Credit / debit card', 'Cash on delivery'].map((method, index) => <label key={method}><input type="radio" name="payment" value={method} defaultChecked={index === 0} required /> {method}</label>)}</div>
        <p>Demo payment. Payments are simulated and no money is charged.</p>
        <label className="check-label"><input type="checkbox" required /> I agree to the terms and return policy.</label>
      </fieldset>
      <aside className="summary">
        <h2>Your order</h2>
        {items.map(line => <div className="checkout-item" key={cartKey(line)}>{line.product && <StoreImage src={line.product.image} alt="" />}<span>{line.product?.name || 'Unavailable product'}<small>{line.size} · {line.color} · Qty {line.quantity}</small></span><b>{money((line.product?.price || 0) * line.quantity)}</b></div>)}
        <p><span>Subtotal</span><b>{money(total)}</b></p><p><span>Delivery</span><b>{money(delivery)}</b></p>
        <p className="total"><span>Total</span><b>{money(total + delivery)}</b></p>
        {error && <p role="alert">{error}</p>}
        <button className="button primary" type="submit" disabled={saving || !valid}>{saving ? 'Saving order…' : 'Continue to demo payment'}</button>
        <button type="button" className="text-link" disabled={saving} onClick={() => navigate('cart')}>Return to bag</button>
      </aside>
    </form>
    {paymentFields && <DemoPayment
      method={String(paymentFields.get('payment'))}
      amount={total + delivery}
      onCancel={() => setPaymentFields(null)}
      onComplete={() => {
        const fields = paymentFields
        setPaymentFields(null)
        void saveOrder(fields)
      }}
    />}
  </section>
}


function About({ navigate }: { navigate: (page: Page) => void }) {
  return <><section className="about-hero"><StoreImage src="/assets/d8e8b.png" alt="Inside the Krahila studio" /><div><span className="pill light">Our story</span><h1>Clothing with room<br />for who you are.</h1><p>Krahila began with a belief that getting dressed should feel expressive, uncomplicated, and entirely your own.</p></div></section><section className="story section"><div><span className="eyebrow">Designed in the Philippines</span><h2>We make the pieces that stay.</h2><p>We work from Talisay City, building collections around real wardrobes and everyday movement. Each piece balances proportion, function, and feeling—never noise.</p><button className="button primary" onClick={() => navigate('shop')}>Explore the collection</button></div><StoreImage src="/assets/f5742.png" alt="Krahila founder in the studio" /></section></>
}

function Contact({ notify }: { notify: (message: string) => void }) {
  return <section className="contact section"><div className="contact-copy"><span className="eyebrow">Contact & support</span><h1>How can we help?</h1><p>Questions about an order, fit, delivery, or a piece you love? Our studio team is here Monday through Saturday.</p><div className="contact-details"><b>hello@krahila.com</b><span>+63 917 555 0148</span><span>Krahila Studio, Talisay City</span></div></div><form onSubmit={(e) => { e.preventDefault(); (e.currentTarget as HTMLFormElement).reset(); notify('Message sent. We’ll reply within one business day.') }}><label>Name<input required /></label><label>Email<input required type="email" /></label><label>Topic<select><option>Order support</option><option>Product & sizing</option><option>Returns</option><option>Press & partnerships</option></select></label><label>Message<textarea required rows={6} /></label><button className="button primary">Send message</button></form></section>
}

function CustomerAccess({ navigate, notify }: { navigate: (page: Page) => void; notify: (message: string) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  return <section className="account"><div className="account-image"><StoreImage src="/assets/f5456.png" alt="Krahila studio brand story" /><div><span className="pill light">Krahila membership</span><h2>Your wardrobe,<br />considered.</h2><p>Save favorites, follow orders, and receive private access to new edits.</p></div></div><div className="account-form"><button className="brand" onClick={() => navigate('home')}>KRAHILA / CLOTHING LINE</button><span className="eyebrow">{mode === 'login' ? 'Welcome back' : 'Join Krahila'}</span><h1>{mode === 'login' ? 'Sign in to your account' : 'Create your account'}</h1><p>{mode === 'login' ? 'Continue to your saved pieces and order history.' : 'Save your edit and receive first access.'}</p><form onSubmit={(e) => { e.preventDefault(); notify(mode === 'login' ? 'Signed in successfully' : 'Your account has been created'); navigate('account') }}>{mode === 'register' && <label>Full name<input required /></label>}<label>Email address<input type="email" required /></label><label>Password<input type="password" minLength={6} required /></label><button className="button primary">{mode === 'login' ? 'Sign in' : 'Create account'}</button></form><button className="text-link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'New to Krahila? Create an account' : 'Already have an account? Sign in'}</button><hr /><button className="staff-link" onClick={() => navigate('admin')}>Krahila staff portal →</button></div></section>
}

function Account({ orders, wishlistCount, navigate, notify }: { orders: CustomerOrder[]; wishlistCount: number; navigate: (page: Page) => void; notify: (message: string) => void }) {
  const products = useCatalog()
  const [view, setView] = useState<'overview' | 'orders'>('overview')
  const activeOrders = orders.filter((order) => order.status !== 'Delivered')
  const orderCard = (order: CustomerOrder) => {
    const orderProducts = order.items.map((item) => ({ ...item, product: products.find((product) => product.id === item.productId) }))
    const first = orderProducts[0]
    const pieceCount = order.items.reduce((sum, item) => sum + item.quantity, 0)
    return <article className="customer-order" key={order.id}><div className="order-card-head"><div><h3>Order {order.id}</h3><p>Placed {order.placed}</p></div><span className={`order-status ${order.status.toLowerCase().replaceAll(' ', '-')}`}>{order.status}</span></div><div className="order-card-body">{first?.product && <StoreImage src={first.product.image} alt={first.product.name} />}<div><b>{first?.product?.name}{orderProducts.length > 1 ? ` + ${orderProducts.length - 1} more` : ''}</b><p>{pieceCount} {pieceCount === 1 ? 'piece' : 'pieces'} · {money(order.total)}</p><small>{order.arrival}</small>{orderProducts.map((item, index) => <p key={`${item.sku}-${index}`}>{item.quantity} × {item.name} · {item.size} · {item.color}</p>)}</div><div className="order-card-actions"><button className="button primary" onClick={() => navigate('tracking')}>{order.status === 'Delivered' ? 'View details' : 'Track order'}</button><button className="button secondary" onClick={() => notify(`Order ${order.id} details opened`)}>Receipt</button></div></div></article>
  }
  return <><section className="account-heading"><div><span className="eyebrow">My Krahila</span><h1>Good morning, Ana.</h1><p>Manage your orders, saved pieces, details, and account security.</p></div><div className="member-status"><span>AR</span><div><small>Krahila member</small><b>Since March 2024</b></div></div></section><section className="account-dashboard section"><aside className="account-sidebar"><div className="profile-summary"><span>AR</span><div><b>Ana Reyes</b><small>ana.reyes@email.com</small></div></div><button className={view === 'overview' ? 'active' : ''} onClick={() => setView('overview')}>Overview</button><button className={view === 'orders' ? 'active' : ''} onClick={() => setView('orders')}>Orders <span>{orders.length}</span></button><button onClick={() => navigate('wishlist')}>Wishlist <span>{wishlistCount}</span></button><button onClick={() => notify('Profile settings opened')}>Profile</button><button className="logout" onClick={() => navigate('access')}>Sign out</button></aside><div className="account-content">{view === 'overview' ? <><div className="account-stats"><button onClick={() => setView('orders')}><b>{activeOrders.length}</b><span>Active orders</span><small>{activeOrders[0]?.arrival || 'Nothing in transit'}</small></button><button onClick={() => navigate('wishlist')}><b>{wishlistCount}</b><span>Saved pieces</span><small>View your wishlist</small></button><button onClick={() => navigate('cart')}><b>1</b><span>Open bag</span><small>Ready when you are</small></button></div><div className="account-section-title"><div><h2>Recent order</h2><p>Your latest Krahila purchase.</p></div><button className="text-link" onClick={() => setView('orders')}>View all orders →</button></div>{orders[0] ? orderCard(orders[0]) : <div className="empty"><h2>No orders yet</h2><p>Your completed orders will appear here.</p><button className="button primary" onClick={() => navigate('shop')}>Start shopping</button></div>}</> : <><div className="account-section-title"><div><span className="eyebrow">Order history</span><h2>Your orders</h2><p>Review purchases, delivery progress, and receipts.</p></div></div><div className="order-list">{orders.map(orderCard)}</div></>}</div></section></>
}

function Footer({ navigate, notify }: { navigate: (page: Page) => void; notify: (message: string) => void }) {
  return <><section className="newsletter"><div><span>KRAHILA NOTES</span><h2>New drops, thoughtful edits, private offers.</h2><p>Sign up for first access and 10% off your next order.</p></div><form onSubmit={(e) => { e.preventDefault(); (e.currentTarget as HTMLFormElement).reset(); notify('Welcome to Krahila Notes. Your 10% code is KRAHILA10.') }}><input id="newsletter-email" type="email" required placeholder="Enter your email address" /><button>Join the list</button></form></section><footer><div><div><b>KRAHILA CLOTHING LINE</b><p>Modern essentials designed in the Philippines for self-expression, movement, and every day in between.</p><button onClick={() => notify('Opening Instagram')}>INSTAGRAM</button> · <button onClick={() => notify('Opening FACEBOOK')}>FACEBOOK</button> · <button onClick={() => notify('Opening TIKTOK')}>TIKTOK</button></div><div className="footer-links"><b>SHOP</b><button onClick={() => navigate('shop')}>New Arrivals</button><button onClick={() => navigate('shop')}>Best Sellers</button><button onClick={() => navigate('wishlist')}>Wishlist</button></div><div className="footer-links"><b>HELP</b><button onClick={() => navigate('contact')}>Contact Us</button><button onClick={() => navigate('tracking')}>Track Order</button><button onClick={() => navigate('contact')}>Returns & Exchanges</button></div><div><b>VISIT & CONTACT</b><p>Krahila Studio, Talisay City,<br />Negros Occidental, Philippines<br />hello@krahila.com<br />+63 917 555 0148<br />Mon–Sat · 9AM–6PM</p></div></div><hr /><small>© 2026 Krahila Clothing Line. All rights reserved.</small><small>SECURE PAYMENTS · GCash · VISA · MC · COD</small></footer></>
}

function SearchModal({ close, openProduct }: { close: () => void; openProduct: (product: Product) => void }) {
  const products = useCatalog()
  const [query, setQuery] = useState('')
  const results = products.filter((product) => product.name.toLowerCase().includes(query.toLowerCase())).slice(0, 4)
  return <div className="modal-backdrop" onMouseDown={close}><div className="search-modal" onMouseDown={(e) => e.stopPropagation()}><div><h2>Search Krahila</h2><button onClick={close} aria-label="Close search">×</button></div><input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search pieces, collections, materials..." /><span>{query ? `${results.length} results` : 'Popular now'}</span><div className="search-results">{results.map((product) => <button key={product.id} onClick={() => openProduct(product)}><StoreImage src={product.image} alt="" /><span><b>{product.name}</b><small>{product.category} · {money(product.price)}</small></span><i>→</i></button>)}</div></div></div>
}

function Admin({ onStore, notify }: { onStore: () => void; notify: (message: string) => void }) {
  const [view, setView] = useState('Dashboard')
  const nav = ['Dashboard', 'Products', 'Inventory', 'Customers', 'Orders', 'Reports', 'Settings', 'Staff']
  return <div className="admin"><aside><button className="admin-brand" onClick={() => setView('Dashboard')}><span>K</span>Krahila Console</button><nav>{nav.map((item) => <button className={view === item ? 'active' : ''} onClick={() => setView(item)} key={item}>{item}</button>)}</nav><div><button onClick={onStore}>View storefront ↗</button><button onClick={onStore}>Sign out</button></div></aside><main><header><div><span>OPERATIONS</span><h1>{view}</h1></div><div><label><span>⌕</span><input placeholder="Search everything" /></label><button onClick={() => notify('No new notifications')}>Notifications</button><button onClick={() => setView('Settings')}>MS</button></div></header>{view === 'Dashboard' ? <Dashboard setView={setView} notify={notify} /> : <AdminTable view={view} notify={notify} />}</main></div>
}

function Dashboard({ setView, notify }: { setView: (view: string) => void; notify: (message: string) => void }) {
  return <div className="dashboard"><div className="welcome"><div><h2>Good morning, Mira.</h2><p>Here’s what’s happening across Krahila today.</p></div><button onClick={() => setView('Products')}>+ Add product</button></div><div className="stats">{[['₱284,560', 'Gross sales', '+12.4%'], ['184', 'Orders', '+8.2%'], ['1,428', 'Customers', '+5.7%'], ['32', 'Low stock items', 'Review']].map(([value, label, trend]) => <article key={label}><span>{label}</span><b>{value}</b><small>{trend}</small></article>)}</div><div className="dashboard-grid"><article className="chart"><div><h3>Revenue overview</h3><select aria-label="Chart period"><option>Last 7 days</option><option>Last 30 days</option></select></div><div className="bars">{[42, 58, 45, 75, 64, 88, 72].map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</div><div className="chart-labels"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div></article><article className="orders"><div><h3>Recent orders</h3><button onClick={() => setView('Orders')}>View all</button></div>{[['#9482', 'Mika Reyes', '₱4,680', 'Paid'], ['#9481', 'Theo Aquino', '₱2,790', 'Packed'], ['#9480', 'Camille Santos', '₱6,280', 'Shipped'], ['#9479', 'Ana Lim', '₱1,890', 'Pending']].map((row) => <button key={row[0]} onClick={() => notify(`Opened order ${row[0]}`)}>{row.map((cell, i) => <span key={cell} className={i === 3 ? `status ${cell.toLowerCase()}` : ''}>{cell}</span>)}</button>)}</article></div></div>
}

function AdminTable({ view, notify }: { view: string; notify: (message: string) => void }) {
  const products = useCatalog()
  const rows = view === 'Products' || view === 'Inventory'
    ? products.slice(0, 6).map((product, index) => [product.name, product.category, `${48 - index * 6} units`, money(product.price)])
    : [['Mika Reyes', 'mika@example.com', '3 orders', 'Active'], ['Theo Aquino', 'theo@example.com', '5 orders', 'Active'], ['Camille Santos', 'camille@example.com', '2 orders', 'New'], ['Ana Lim', 'ana@example.com', '8 orders', 'Active']]
  return <div className="admin-content"><div className="admin-tools"><div><h2>Manage {view.toLowerCase()}</h2><p>Review, organize, and update your Krahila operations.</p></div><button onClick={() => notify(`New ${view.toLowerCase()} workflow opened`)}>+ Add new</button></div><div className="admin-table"><div className="table-tools"><input placeholder={`Search ${view.toLowerCase()}...`} /><select aria-label="Filter records"><option>All records</option><option>Active</option><option>Needs review</option></select></div>{rows.map((row, index) => <button className="table-row" key={index} onClick={() => notify(`Opened ${row[0]}`)}>{row.map((cell, i) => <span key={i}>{i === 0 && view !== 'Customers' ? <StoreImage src={products[index]!.image} alt="" /> : null}{cell}</span>)}<b>•••</b></button>)}</div></div>
}
