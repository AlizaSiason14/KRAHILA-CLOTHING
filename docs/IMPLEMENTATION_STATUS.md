# Implementation status

This checklist records the functional audit and the remaining work for both Krahila systems. The working baseline was refreshed to main at c848c93 before this update. Several fixes landed on main after the original audit, so the earlier findings require the qualifications below.

| Workstream | Current implementation | Remaining work |
| --- | --- | --- |
| Admin authentication and permissions | Supabase password sign-in and verified admin app metadata are present on main. | Verify live access policies. Replace the decorative role picker, MFA toggle, and recovery message with enforced workflows. |
| Database access controls | Catalog RPCs check admin app metadata in the supplied SQL. | Audit live order, customer, and staff ownership policies. Apply any required changes through an authorized administration connection. |
| Shared catalog and pictures | Admin catalog reads and writes use Supabase. The standalone storefront has a shared catalog endpoint. Picture preparation and editing controls exist. | Verify production synchronization, photo durability, category persistence, and data migration across browsers. |
| Checkout variants and stock | Customer orders are saved through the server order endpoint. | Preserve selected sizes and colors in cart items. Validate and reserve shared stock atomically. Restore stock once for a void or return. |
| Payments and refunds | A later change on main adds an explicit demo payment flow. | Configure and verify real payment processing, payment callbacks, return records, and refunds when production payment is required. |
| Staff administration | A directory and local invite/deactivation controls exist. | Implement real invitations, enforce role changes and revocation, and record staff actions. |
| Invoices and shipping labels | This update generates a downloadable printable invoice and address label from the selected saved order. | Paid courier labels, postage, tracking numbers, and provider integration remain pending. |
| Reports and analytics | Reports use saved orders and offer CSV and summary downloads. | Group trends by actual dates, distinguish report categories, correct XS counts, distinguish unpaid orders and samples, and generate an actual PDF summary. |
| Customer sessions and profiles | Verified customer identity, refresh handling, inactivity expiry, and editable profiles have landed on main. | Check all profile update responses and verify directory synchronization and signup confirmation behavior. |
| Contact and marketing | Contact, newsletter, and social controls are visible. | Persist and deliver messages, store subscriptions, and configure real social destinations. |
| Tax and delivery configuration | Admin settings and customer checkout contain separate calculations. | Read shared tax and delivery rules in both systems and verify identical totals. |
| Order detail interaction | This update opens the selected Order Registry row in a right-side drawer with keyboard access and closing controls. | Complete live signed-in verification after deployment. |
| Production verification | Local type, build, and browser checks are performed per update. | Verify live role permissions, database migrations, provider integrations, and signed-in customer/admin workflows. |

## Validation boundaries

Browser tests use isolated sessions and synthetic service responses for writes. Production migration and integration verification is tracked separately from local checks.

The original supplier migration is stored under supabase/migrations. Applying migrations and changing live access policies requires an authorized Supabase administration connection. Payment, email, and courier integrations require the owner's corresponding service configuration. Keep credential values in secure environment settings.

## Workspace preservation

The restored workspace contained older uncommitted onboarding edits. Those were preserved in a Git stash before the checkout was advanced to the current remote main. The newer catalog and authentication implementation is the baseline for further changes.
