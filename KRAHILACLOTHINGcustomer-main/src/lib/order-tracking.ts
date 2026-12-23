const statuses = ['Pending', 'Processing', 'Shipped', 'Delivered']
const labels = ['Order placed', 'Processing', 'Shipped', 'Delivered']
const descriptions: Record<string, string> = {
  Pending: 'Your order is saved and awaiting processing by the store.',
  Processing: 'The store has marked your order as processing.',
  Shipped: 'The store has marked your order as shipped.',
  Delivered: 'The store has marked your order as delivered.',
  Voided: 'This order has been voided. Contact the store if you need help.',
}
export function trackingProgress(status: string) {
  const current = statuses.indexOf(status)
  return {
    description: descriptions[status] || 'Contact the store for an update on this order.',
    stages: current < 0 ? [] : labels.map((label, index) => ({ label, state: index < current ? 'done' : index === current ? 'active' : 'upcoming' })),
  }
}
