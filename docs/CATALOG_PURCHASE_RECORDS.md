# Adding purchase records through the signed-in admin app

Open Suppliers and click **Add purchase records**. This uses the existing authenticated Supabase supplier save and create_purchase_order RPC; no new migration, anonymous write access, or separate chat admin token is required. It is not run automatically on page load.

The action fills one record per catalog product with a valid inventory variant. It selects the variant with the most delivered, non-sample sales; ties use SKU order. Quantities follow delivered demand, or the selected variant's restock gap (minimum one unit) when no sales exist. Unit costs use the approved 60% weighted selling-price rule, falling back to current product price. Data origin and unverified supplier identity are explained in Cost basis. Creation timestamps come from Supabase; these are not asserted to be historical invoices or goods receipts.

Records use a reserved provenance supplier, temporarily activated for the guarded creation RPC and restored afterward, and are excluded from the normal supplier selector and active-supplier count. Stable IDs prevent duplicate creation after uncertain responses; refreshing and retrying skips products with confirmed history. A partial failure reports how many records were confirmed and retains entered records. Existing SQL-imported history is recognized and not duplicated.

This action never calls receive_purchase or add_inventory_stock. Generated records have no Receive stock action, do not affect real received-cost or operational purchasing totals, and can supply the separately calculated average-unit-cost display when real receipts are absent. Original supplier records and operational receipts are preserved. Catalog, sales, and purchasing lookup errors block generation.

Tests use synthetic services and isolated PostgreSQL only. Live record creation requires the user to click the deployed action while signed in as an authorized administrator. This chat has not inserted production records.
