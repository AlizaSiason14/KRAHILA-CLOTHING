# Total Sales

The dashboard uses the Year and Month summary filters on UTC order creation dates. Only Delivered orders with explicit payment_status = paid and an explicit nonnegative refunded_subtotal (including 0) contribute. The calculation sums each order's subtotal less its refunded merchandise subtotal, in currency cents. Tax, voids, pending fulfillment, unpaid/refunded orders, and samples do not contribute. Partially refunded orders contribute their remaining merchandise value.

Supabase order reads optionally map payment_status and refunded_subtotal; these fields are not written or defaulted by browser order creation or status changes. They must come from an authoritative payment/refund process. refunded_subtotal must exclude tax and stay between 0 and the merchandise subtotal. Updating delivery status or selecting a payment method does not prove payment.

Current repository order creation does not record payment confirmation or refunds. If any completed order has missing or invalid payment/refund information, the period displays Unavailable with an explanation, rather than an incomplete number or fabricated zero. A period with no completed qualifying orders displays zero. No database migration or payment-provider integration is applied by this UI change; payment/refund integrations remain required to populate these facts in production.

Browser tests use synthetic payment facts and check missing-data behavior, tax exclusion, partial refunds, pending/void/sample exclusion and year/month filtering. No live financial records are modified by the tests or this card.
