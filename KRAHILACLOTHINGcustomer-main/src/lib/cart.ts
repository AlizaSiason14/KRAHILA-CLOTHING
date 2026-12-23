export type CartLine = { productId: string; size: string; color: string; quantity: number }
export type Cart = Record<string, CartLine>
export const cartKey = (line: Pick<CartLine, 'productId' | 'size' | 'color'>) => JSON.stringify([String(line.productId), line.size, line.color])

// Legacy quantities have no reliable variant. Retain them for explicit reselection.
export function readCart(value: unknown): Cart {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const result: Cart = {}
  for (const [key, raw] of Object.entries(value)) {
    const line = typeof raw === 'number' ? { productId: key, size: '', color: '', quantity: raw } : raw as CartLine
    if (!line || typeof line.productId !== 'string' || typeof line.size !== 'string' || typeof line.color !== 'string' || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 100) continue
    result[cartKey(line)] = { productId: line.productId, size: line.size, color: line.color, quantity: line.quantity }
  }
  return result
}
export function setCartVariant(cart: Cart, key: string, patch: Partial<CartLine>): Cart {
  const old = cart[key]
  if (!old) return cart
  const next = { ...cart }; delete next[key]
  const line = { ...old, ...patch }
  if (line.quantity <= 0) return next
  const newKey = cartKey(line)
  return { ...next, [newKey]: { ...line, quantity: Math.min(100, line.quantity + (next[newKey]?.quantity || 0)) } }
}
