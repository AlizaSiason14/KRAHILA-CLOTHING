# Sample supplier purchase history

Run `supabase/sample-purchase-history.sql` in the project's authorized Supabase SQL Editor after `admin-operations.sql`. Load the February–September 2026 sample sales first. Reload Suppliers after running the script.

The script generates a fictional inactive supplier and deterministic purchase IDs from month and SKU. Each record aggregates non-void SAMPLE sales for a matching size/color variant. Quantities equal units sold; estimated unit costs are 60% of weighted sale prices. Assumed purchase/receipt dates are the first UTC day of the month. Missing/deleted variants are skipped. No actual supplier costs or historical procurement dates are asserted.

Reruns leave existing purchases unchanged and can add newly available month/variant groups. The script never updates inventory or invokes receipt functions. The presentation UI shows real purchases only, hides these sample rows, and excludes them from operational purchasing totals and inventory-card received costs. Imported sample records remain in the database; the app offers no receipt action for them. Real supplier purchases remain unchanged.

Production import has not been executed from this environment: an authorized database administration connection is not configured. The final query reports the number of imported sample rows when executed by the project owner.
