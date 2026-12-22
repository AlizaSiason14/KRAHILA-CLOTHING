# Implementation status

This checklist records the functional audit and the remaining work for both Krahila systems. This update continues from main at e7cfae8. Source implementation, isolated tests, and live database activation are tracked separately.

| Workstream | Current implementation | Remaining work |
| --- | --- | --- |
| Admin authentication and permissions | Verified admin metadata assigns access. Password recovery calls Supabase and a recovery-session form updates the password. Authenticator enrollment, verification, removal, and sign-in challenges are implemented. | Verify real recovery email delivery and allowed redirect URLs. Audit live policies, including MFA assurance enforcement on database operations. Store Manager and Cashier permissions still require a server-enforced role design. |
| Database access controls | Catalog RPCs check admin app metadata in the supplied SQL. | Audit live order, customer, and staff ownership policies. Apply any required changes through an authorized administration connection. |
| Shared catalog and pictures | Admin catalog reads and writes use Supabase. Picture controls exist. Category creation now calls an admin-only Supabase RPC and reads the shared category directory. | Apply admin-operations.sql to activate categories. Verify production synchronization, picture durability, and legacy category migration across browsers. |
| Suppliers and purchasing | Supabase supplier directory, purchase creation, receipt RPC, dashboard totals, error feedback, refresh, and stable purchase IDs for retries are implemented. Stock and receipt commit together. | Apply admin-operations.sql. Verify live receipts and permissions. Import any older browser-only supplier/purchase records after reviewing their stock impact. |
| Manual inventory restocking | Manual additions call an admin-only stock RPC with a stable retry ID, record an adjustment audit entry, and reload shared inventory. Create Purchase Order opens Suppliers and preserves stock until receipt. | Apply admin-operations.sql. Add adjustment-history screens and a reconciliation workflow. |
| Checkout variants and stock | Customer orders are saved through the server order endpoint. | Preserve selected sizes and colors in cart items. Validate and reserve shared stock atomically. Restore stock once for a void or return. |
| Payments and refunds | A later change on main adds an explicit demo payment flow. | Configure and verify real payment processing, payment callbacks, return records, and refunds when production payment is required. |
| Staff administration | A directory and local invite/deactivation controls exist. | Implement real invitations, enforce role changes and revocation, and record staff actions. |
| Invoices and shipping labels | This update generates a downloadable printable invoice and address label from the selected saved order. | Paid courier labels, postage, tracking numbers, and provider integration remain pending. |
| Reports and analytics | Reports use actual UTC dates, both date boundaries, five distinct report views, exact size counts including XS, operational/sample filters, formula-safe CSV, and real PDF downloads. Dashboard trends use real dates and exclude samples. Pending order value and cancellations are labeled accurately. | Settlement, refunds, returns and defects require dedicated records. Historical collection attribution currently uses the current product category. PDF built-in fonts support Latin text; CSV preserves full Unicode names. Verify live exported totals. |
| Customer sessions and profiles | Verified customer identity, refresh handling, inactivity expiry, and editable profiles have landed on main. | Check all profile update responses and verify directory synchronization and signup confirmation behavior. |
| Contact and marketing | Contact, newsletter, and social controls are visible. | Persist and deliver messages, store subscriptions, and configure real social destinations. |
| Tax and delivery configuration | Admin settings and customer checkout contain separate calculations. | Read shared tax and delivery rules in both systems and verify identical totals. |
| Order detail interaction | This update opens the selected Order Registry row in a right-side drawer with keyboard access and closing controls. | Complete live signed-in verification after deployment. |
| Production verification | Local type, build, and browser checks are performed per update. | Verify live role permissions, database migrations, provider integrations, and signed-in customer/admin workflows. |

## Validation boundaries

Browser tests use isolated sessions and synthetic service responses for writes. Production migration and integration verification is tracked separately from local checks.

The active setup script is [supabase/admin-operations.sql](../supabase/admin-operations.sql). It supports the existing catalog and the earlier supplier schema, is safe to rerun, and uses the same verified admin app metadata as the catalog RPCs. Follow [database activation](DATABASE_ACTIVATION.md) before using purchasing and categories in production. The original migration under supabase/migrations is retained for history and must not be rerun over existing catalog tables.

Read-only checks of the connected project returned HTTP 404 / PGRST205 for categories, suppliers, and purchase_orders. This environment has no database administration connection, service-role credential, or migration tool for that project. The setup script has been tested in an isolated PostgreSQL engine and has **not** been applied to production. Applying it and changing live access policies requires an authorized Supabase administration connection. Payment, email, and courier integrations require the owner's corresponding service configuration. Keep credential values in secure environment settings.

`npm test` in KRAHILAADMIN-main runs analytics, access-gate, and PostgreSQL tests. `python tests/browser-admin.py` runs optional headless checks against a configured local app with Playwright and Chromium. Browser checks stub Supabase requests and use synthetic accounts and transactions. They verify report filtering and exports, supplier errors and retries, receipt and adjustment confirmation, category reloads, password recovery, authenticator enrollment, and MFA sign-in.

## Workspace preservation

The restored workspace contained older uncommitted onboarding edits. Those were preserved in a Git stash before the checkout was advanced to the current remote main. The newer catalog and authentication implementation is the baseline for further changes. Existing browser-only purchasing data is preserved under the local storage backup key ending in _before_shared_purchasing before shared records become authoritative. Purchasing and transaction records are no longer read from a browser cache as their source of truth.
