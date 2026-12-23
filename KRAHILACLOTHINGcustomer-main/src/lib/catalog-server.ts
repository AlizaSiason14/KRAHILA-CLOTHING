import 'server-only'
import { createClient } from '@supabase/supabase-js'
import type { Product } from './catalog'

export async function loadProducts(): Promise<Product[]> {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xxdulxtarlppmeinglen.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_oV-YbsbLLtfE1GOBAJq4Vg_gkWZSlRv',
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  const products: Product[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client.from('products').select('*')
      .order('created_at', { ascending: false }).order('id').range(offset, offset + 499)
    if (error) throw new Error('Unable to read products from Supabase')
    for (const row of data) {
      const image = row.image || '/assets/linen-ivory.jpg'
      products.push({
        id: /^\d+$/.test(row.id) ? Number(row.id) : row.id,
        name: row.name, category: row.category, price: Number(row.price),
        audience: row.presentation?.audience || 'Female',
        image: /^(https?:\/\/|data:image\/|\/)/.test(image) ? image : `/assets/${image}`,
        colors: (row.colors || []).join(' · '), sizes: row.sizes || [],
        images: row.images || [], description: row.description || '', badge: row.badge,
        rating: row.presentation?.rating || 0, reviewCount: row.presentation?.reviewCount || 0,
        review: row.presentation?.review || { quote: '', author: '', location: '' },
      })
    }
    if (data.length < 500) return products
  }
}
