# Reconstructed purchase history

Run `supabase/reconstructed-purchase-history.sql` in an authorized Supabase SQL Editor after `admin-operations.sql`. This generates history from all delivered, non-sample sales with matching inventory product/size/color variants. Missing/deleted variants are skipped. Refresh purchasing after import; the final SQL query returns the imported count.

Each UTC month/SKU group uses sold units as purchase quantity and 60% of the weighted selling price as unit cost. Purchase/closure dates are assumed to be the first day of the sale month. Supplier identity is unknown and uses a reserved inactive provenance supplier. Cost basis is retained in the UI details. These are reconstructed history records, not verified supplier invoices.

The transaction locks inventory against concurrent writes and asserts every SKU quantity is unchanged before committing. Any detected stock change rolls back the transaction. It inserts history only, never updates inventory and never calls stock/receipt RPCs. Historical rows have closure timestamps so the existing receipt RPC cannot increment stock. Deterministic IDs and conflict handling prevent duplicate history on reruns. Existing rows are never updated. The UI shows numeric costs and historical cost-basis details, offers no receipt action, and excludes reconstructed records from verified received costs and operational purchasing totals. Actual receipts retain priority over the approved display calculation.

Live import remains pending until an authorized administration connection executes the script. Public/publishable keys cannot execute this import. Do not weaken database policies to enable it.

Dashboard summary cards have independent Year and Month filters (UTC), defaulting to all years. Changing the year resets the month. Value and units exclude voids; order count retains all operational statuses. Low-stock warnings always reflect current inventory. Existing chart filters remain independent.

For a migration-free alternative, use **Suppliers → Add purchase records** in the signed-in admin app. This fills one record per product through the existing guarded purchase RPC, with current server creation timestamps and no goods receipt. See [the app action](CATALOG_PURCHASE_RECORDS.md) for its exact source and retry rules.
