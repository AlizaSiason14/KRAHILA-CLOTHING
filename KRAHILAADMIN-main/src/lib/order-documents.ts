import type { Order, StoreSettings } from "../types"

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character]!,
  )
}

export function downloadOrderDocuments(
  order: Order,
  settings: StoreSettings,
): void {
  const money = (amount: number) =>
    escapeHtml(
      `${settings.currencySymbol}${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    )
  const address = escapeHtml(order.shippingAddress).replace(/\r?\n/g, "<br>")
  const adjustment =
    Math.round((order.total - order.subtotal - order.tax) * 100) / 100
  const rows = order.items
    .map(
      (item) => `
    <tr>
      <td>${escapeHtml(item.name)}<small>${escapeHtml(item.sku)} · ${escapeHtml(item.size)} · ${escapeHtml(item.color)}</small></td>
      <td>${item.qty}</td><td>${money(item.unitPrice)}</td><td>${money(item.unitPrice * item.qty)}</td>
    </tr>`,
    )
    .join("")
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Invoice and shipping label · ${escapeHtml(order.id)}</title>
<style>
  * { box-sizing: border-box; }
  body { max-width: 900px; margin: 32px auto; padding: 0 24px; color: #17211c; font: 14px/1.5 Arial, sans-serif; }
  h1, h2, p { margin: 0 0 12px; }
  h1 { font-size: 26px; } h2 { font-size: 20px; }
  header, .columns { display: flex; justify-content: space-between; gap: 32px; margin-bottom: 28px; }
  .columns > div { flex: 1; overflow-wrap: anywhere; }
  small { display: block; color: #58625c; }
  table { border-collapse: collapse; width: 100%; margin: 24px 0; }
  th, td { text-align: left; border-bottom: 1px solid #d9dfda; padding: 12px 8px; vertical-align: top; }
  th { background: #f4f6f4; } th:not(:first-child), td:not(:first-child) { text-align: right; }
  .totals { width: 320px; max-width: 100%; margin-left: auto; }
  .totals p { display: flex; justify-content: space-between; gap: 20px; }
  .total { border-top: 2px solid #17211c; padding-top: 12px; font-weight: bold; }
  .label { border: 2px solid #17211c; padding: 28px; margin-top: 48px; overflow-wrap: anywhere; }
  .recipient { font-size: 23px; } .address { font-size: 18px; }
  button { margin-bottom: 28px; padding: 10px 18px; background: #006b47; border: 0; border-radius: 6px; color: white; cursor: pointer; }
  @media (max-width: 600px) { header, .columns { display: block; } .columns > div { margin-bottom: 18px; } }
  @page { margin: 16mm; }
  @media print { body { max-width: none; margin: 0; padding: 0; } button { display: none; } .label { break-before: page; margin-top: 0; } tr { break-inside: avoid; } }
</style></head><body>
<button type="button" onclick="window.print()">Print / Save as PDF</button>
<header><div><h1>${escapeHtml(settings.brandName)}</h1><p>Invoice ${escapeHtml(order.id)}</p></div><div>
<p>Placed ${escapeHtml(order.createdAt)}</p><p>Channel ${escapeHtml(order.channel)}</p><p>Order status ${escapeHtml(order.status)}</p>
</div></header>
<div class="columns"><div><h2>Customer</h2><p><strong>${escapeHtml(order.customerName)}</strong><br>${escapeHtml(order.customerEmail)}<br>${escapeHtml(order.phone)}</p></div>
<div><h2>Delivery address</h2><p>${address || "No delivery address recorded"}</p><p>Payment method ${escapeHtml(order.paymentMethod)}</p></div></div>
<table><thead><tr><th>Product / variant</th><th>Quantity</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
<div class="totals"><p><span>Subtotal</span><span>${money(order.subtotal)}</span></p><p><span>Tax</span><span>${money(order.tax)}</span></p>
${
  adjustment
    ? `<p><span>Other charges / discounts</span><span>${money(adjustment)}</span></p>`
    : ""
}
<p class="total"><span>Grand total</span><span>${money(order.total)}</span></p></div>
<p><small>This document records the order details. Payment confirmation is recorded separately.</small></p>
<section class="label"><h2>Shipping label</h2><p>${escapeHtml(settings.brandName)} · Order ${escapeHtml(order.id)}</p>
<p class="recipient"><strong>${escapeHtml(order.customerName)}</strong></p><p class="address">${address || "No delivery address recorded"}</p>
<p>Mobile ${escapeHtml(order.phone) || "Not provided"}<br>Email ${escapeHtml(order.customerEmail) || "Not provided"}</p>
<p><small>Address label for packing and delivery. Courier postage and tracking are arranged separately.</small></p></section>
</body></html>`
  const url = URL.createObjectURL(
    new Blob([html], { type: "text/html;charset=utf-8" }),
  )
  const link = document.createElement("a")
  link.href = url
  link.download = `invoice-and-label-${order.id.replace(/[^a-z0-9_-]/gi, "-")}.html`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
