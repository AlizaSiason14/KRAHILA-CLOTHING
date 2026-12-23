# Variant, stock and order privacy draft

Status: **unmerged; sales-stock.sql has not been applied to production**. A separately approved compatibility fix, `admin-order-status.sql`, is active on the live project: verified admins may update only the status column. It restores the currently deployed status-save flow without merging PR16 or changing order values. The full stock/ownership migration supersedes this compatibility policy and revokes its column grant. The existing purchasing, cost-basis disclosures, reports, profile/MFA flows, dashboard charts and demo payment experience are retained.

## Result

- Customer bag lines are keyed by product, size and color. Different variants remain separate, survive reload, appear at checkout, and appear in saved customer/admin order details. Earlier quantity-only bags require explicit size/color reselection; no variant is invented. Gallery picture labels no longer replace a selected color.
- The customer HTTP checkout and admin POS call `create_sales_order`. It derives owner identity from verified Auth claims, reads database prices, validates product/size/color and quantity, allocates exact inventory SKUs, and commits the order plus stock movements together. Product locks and inventory row locks serialize competing buyers, receipts and catalog writes.
- Request IDs are scoped to the authenticated caller. The database compares normalized request details before returning an earlier order. Identical retries return the original order without another deduction; changed details with the same reference fail. POS retains uncertain request references across reloads.
- Admin fulfillment uses `set_sales_order_status`. Voiding a stock-tracked order restores its recorded SKU quantities once. A voided order cannot be reopened; a new order must be created. Legacy orders have no automatic stock movements and are never deducted or restored retroactively.
- Orders gain an immutable customer owner UUID. Anonymous reads and writes are revoked. Signed-in customers can select only their own orders; verified admins can read the registry. Operational direct inserts, edits and deletes are denied. The existing admin-only sample importer remains available and cannot create operational stock movements.
- Product-only edits no longer resend stale stock quantities. Admin and customer stock displays refresh from shared inventory rather than a local deduction.

## Validation

- Both applications pass TypeScript checks. Vite and standard Next production builds pass. Next's route table keeps `/` static and customer/account/order APIs dynamic as required for signed-in data and fresh inventory.
- `npm test` in KRAHILAADMIN-main covers the existing access/analytics/purchasing/cost-basis tests plus cart migration, variant separation, sales RLS, server price/identity derivation, rollback of a partially allocated multi-line order, split warehouse allocation, retry behavior and void restoration.
- `tests/sales-workflow.py --database` ran against isolated PostgreSQL 17: 10 units → receive 5 → 15 → sell 2 → 13 → reconnect/retry → 13. POS also deducts persistently. Two concurrent buyers of the final unit yield one successful order and one insufficient-stock error. Two concurrent identical requests yield one order and one stock movement.
- `tests/browser-sales-workflow.py` ran both actual app interfaces and the actual customer HTTP order handler against that PostgreSQL instance using fixture Auth/REST transport. It verifies receiving, exact variant persistence, separate variants of one product, bag reload, checkout, duplicate HTTP submission, invalid variants, customer/account and admin order details, cross-customer and anonymous denials, status synchronization and refreshed inventory. It also exercises POS stock deduction, retry and void through the app and shared routine.
- `tests/browser-admin.py` passes the existing UI regression checks with synthetic service responses. No production accounts, orders, stock quantities or policies were changed by the draft tests.

The fixture transport supplies test identities; these are not real production password/MFA sign-ins. Production Supabase gateway authorization must be rechecked after activation. The Figma-specific `payload build`/`figma make verify-deploy` lifecycle cannot be verified in this Cloud checkout because its Figma environment metadata/CLI is unavailable. The normal `next build`, route compilation and live local HTTP/UI checks passed without altering platform configuration.

## Controlled rollout, after review

1. Pause checkout/POS for a coordinated release. Review and apply [sales-stock.sql](../supabase/sales-stock.sql) through the authorized Supabase connection, then release both applications together. Older app instances will fail safely rather than bypass stock or privacy checks. Keep the existing purchasing setup.
2. Test anonymous direct REST reads for orders (must be denied), two real customer sessions (each sees only its orders), and an authenticated admin session. Test the controlled receive/sale/retry sequence again with designated records before reopening sales.
3. Existing order rows remain unchanged with null owner IDs and `stock_applied=false`. They remain accessible to admins. Do not assign customer ownership by unreviewed email matching: the previous public insert policy did not establish trusted ownership. Reconcile historical ownership from verified provenance before exposing older records to customers.
4. Do not retroactively deduct stock for historical/sample/reconstructed purchases or orders. This change does not establish actual payments, refunds or supplier invoice costs. Existing online/POS tax and delivery rules are preserved; tax-policy harmonization is separate work.

## Repeating the isolated tests

Use a disposable `postgres:17-alpine` Docker container named `krahila-sales-tests` with `POSTGRES_HOST_AUTH_METHOD=trust` and **no published database port**. `sales-workflow.py --database` initializes a fresh test container; it must never point at production. `--serve` exposes a local test transport on 127.0.0.1:5440. Start the two apps with that URL as their Supabase URL and a synthetic public key, then run `browser-sales-workflow.py`. The browser script resets only records inside the named disposable container. Remove the container after testing.


## Status-save and tracking follow-up

The deployed direct status update returned zero rows because the live orders table had no UPDATE RLS policy. On explicit approval, `allow_verified_admin_order_status_updates` was applied. A rolled-back live database-role test confirmed exactly one matching admin update, zero customer updates, and denial of order-content edits. The actual order stayed Pending. Anonymous status writes remain denied. This is a targeted status-save repair, not activation of the full PR16 privacy/stock migration.

The unmerged tracking UI follow-up shows recorded fulfillment progress, checks status every 15 seconds while visible, refreshes on focus and provides manual lookup/refresh. It handles expired sessions, not-found references, transient failures and long references on mobile. No carrier locations or event timestamps are invented. `tests/browser-tracking.py` covers these states with synthetic HTTP responses; `order-tracking.test.mjs` verifies status progress mapping.
