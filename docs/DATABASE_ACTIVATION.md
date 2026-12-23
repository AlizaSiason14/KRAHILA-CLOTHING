# Activate shared purchasing and categories

The app expects the connected Supabase project at `xxdulxtarlppmeinglen.supabase.co`.
The purchasing setup was activated and verified through the authorized Supabase connection on December 23, 2026. The database has three existing suppliers and zero purchase orders. Anonymous requests to supplier and purchase tables are denied as intended; use a verified admin session.

Live tests exercised purchase creation, receipt retries, adjustment retries, audit records, and customer/anonymous denial inside a rolled-back transaction. No verification purchases or stock changes were retained. See [verification results](INVENTORY_PURCHASING_VERIFICATION.md).

The following steps document setup for another project or a future reapplication.

1. Review [admin-operations.sql](../supabase/admin-operations.sql) with the project administrator.
2. In the project's authorized SQL editor or migration administration connection, run that script. It assumes the existing `products` and `inventory` tables and can be rerun. The earlier supplier migration creates existing catalog tables and should not be rerun over this project.
3. Sign in with an administrator whose verified `app_metadata.role` is `admin`. Customer-editable user metadata does not grant access.
4. Refresh Products and Suppliers. Add a category and supplier, then check that another signed-in admin browser sees the saved records.
5. Create a purchase against a real inventory SKU. Creating it must leave stock unchanged. Receive it after the goods arrive, then verify the shared quantity. Retrying the same receipt must leave that quantity unchanged.
6. Check that customer and anonymous sessions cannot read supplier/purchase information or execute purchasing and stock RPCs.

The script grants supplier editing to authenticated admins, keeps purchase creation and receipt timestamps server owned, and commits each stock receipt in a database transaction. Manual stock additions use a unique adjustment ID and append an admin-attributed audit record in inventory_adjustments. Retrying that adjustment ID preserves stock. It coordinates stock changes with the existing catalog RPCs and validates active suppliers, quantities, and costs.

Old browser-only suppliers and purchases are preserved locally in a backup key ending in `_before_shared_purchasing`. Review them before import, particularly records already received in the old browser state. The app does not silently import those receipts or change shared stock for them.

# Activate account recovery and authenticators

Add the deployed admin origin and path to Supabase Auth's allowed redirect URLs. Verify password recovery with a real administrator's inbox. The admin app requests a reset link and shows a new-password form when Supabase establishes a recovery session.

Settings → Account security supports TOTP enrollment. Scan the setup QR code, verify the code, then test a fresh sign-in. Enrolled administrators must complete the challenge before the dashboard opens. Keep the setup key private. Verify database policies separately for the required MFA assurance level; the portal's challenge is not a replacement for database access controls.

# Remaining integration prerequisites

Real payment settlement and refunds, staff invitation delivery and authorization, contact/newsletter delivery, and paid courier labels require their corresponding service configuration and durable backend workflows. Their status is tracked in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).
