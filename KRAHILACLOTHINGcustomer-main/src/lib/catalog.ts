export type Product = {
  variants?: { sku: string; size: string; color: string; qty: number }[]
  id: string | number
  name: string
  audience: 'Female' | 'Male' | 'Teenager' | 'Baby'
  sizes?: string[]
  description?: string
  images?: string[]
  category: string
  price: number
  image: string
  badge?: string
  colors: string
  rating: number
  reviewCount: number
  review: {
    quote: string
    author: string
    location: string
  }
}

export const products: Product[] = [
  { id: 1, name: 'Relaxed Linen Shirt', audience: 'Female', category: 'Tops', price: 1890, image: '/assets/linen-ivory.jpg', badge: 'New', colors: 'Ivory · Sand · Sage', rating: 4.9, reviewCount: 84, review: { quote: 'The linen feels beautifully soft and the relaxed cut still looks polished after a full day.', author: 'Mika R.', location: 'Quezon City' } },
  { id: 2, name: 'Heritage Shearling Jacket', audience: 'Male', category: 'Outerwear', price: 3490, image: '/assets/shearling-chestnut.jpg', badge: 'Sale', colors: 'Chestnut · Espresso · Black', rating: 4.8, reviewCount: 126, review: { quote: 'Warm without feeling bulky. The cut sits cleanly over a knit and the finish feels genuinely premium.', author: 'Marco L.', location: 'Makati City' } },
  { id: 3, name: 'Denim Workwear Jacket', audience: 'Male', category: 'Outerwear', price: 2790, image: '/assets/workwear-indigo.jpg', badge: 'Bestseller', colors: 'Indigo · Washed black · Ecru', rating: 4.9, reviewCount: 98, review: { quote: 'The denim has the right weight and structure. It is an easy everyday layer that gets better with wear.', author: 'Theo A.', location: 'Makati City' } },
  { id: 4, name: 'Oversized Everyday Hoodie', audience: 'Teenager', category: 'Tops', price: 1890, image: '/assets/hoodie-sage.jpg', badge: 'New', colors: 'Sage · Oat · Charcoal', rating: 4.7, reviewCount: 63, review: { quote: 'The oversized fit is exactly right and the inside is really soft. It has become my everyday hoodie.', author: 'Bea C.', location: 'Pasig City' } },
  { id: 5, name: 'Bias Cut Midi Dress', audience: 'Female', category: 'Dresses', price: 2990, image: '/assets/dress-black.jpg', colors: 'Black · Pearl · Burgundy', rating: 4.9, reviewCount: 71, review: { quote: 'The drape is so flattering and effortless. I wore it to dinner and felt comfortable all evening.', author: 'Camille S.', location: 'Cebu City' } },
  { id: 6, name: 'Organic Cotton Baby Romper', audience: 'Baby', category: 'Onesies', price: 890, image: '/assets/romper-oat.jpg', badge: 'New', colors: 'Oat · Chalk · Sky', rating: 4.8, reviewCount: 57, review: { quote: 'The cotton is incredibly soft, the snaps make changes easy, and it washes beautifully.', author: 'Nina P.', location: 'Taguig City' } },
  { id: 7, name: 'Relaxed Cotton Overshirt', audience: 'Teenager', category: 'Tops', price: 1690, image: '/assets/overshirt-cream.jpg', colors: 'Cream · Stone · Navy', rating: 4.7, reviewCount: 112, review: { quote: 'It works open over a tee or buttoned up. The relaxed fit looks good without feeling too formal.', author: 'Luis G.', location: 'Bacolod City' } },
  { id: 8, name: 'Soft Knit Baby Set', audience: 'Baby', category: 'Sets', price: 1290, image: '/assets/baby-set-sage.jpg', badge: 'Limited', colors: 'Sage · Oat · Rose', rating: 4.8, reviewCount: 76, review: { quote: 'The knit is soft against sensitive skin and the two-piece set makes dressing very easy.', author: 'Iris M.', location: 'Manila' } },
]
