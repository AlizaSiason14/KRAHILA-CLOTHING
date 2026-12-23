# Inventory and purchasing verification

Verified December 23, 2026 against the current main baseline and Supabase project `xxdulxtarlppmeinglen`.

## Application changes

- Inventory defaults to product cards with a variant-table alternative. Existing purchase navigation and shared stock additions remain available.
- Stock and product forms await the shared save, retain entered values on failure, and show confirmation only after success.
- Costs use quantity-weighted received purchase costs for matching SKUs; unknown costs are not replaced with zero. Sales exclude sample and voided orders.
- Purchasing uses the authenticated shared store. No duplicate fetch path, browser purchase import, or generated history is used.
- History links purchase IDs, suppliers, SKUs, product names and receipt dates, supports search, and distinguishes a failed lookup from an empty result.

## Checks

- TypeScript: `npx tsc --noEmit` passed.
- Production build passed; Vite retains its bundle-size advisory.
- `npm test`: all 10 access, analytics and PostgreSQL tests passed, including setup reruns, failed-receipt rollback and retry behavior.
- `python tests/browser-admin.py` passed. Covers recovery/MFA, reports/exports, categories, supplier-save failures, purchase retries, receipts, additions, cards, count-edit/product-edit errors and confirmations, weighted cost, sales exclusions, history search/retry, mobile rendering, POS and local-reset preservation. Service responses and accounts in these browser tests are synthetic.
- Chart browser checks run separately to preserve the current dashboard interactions.

## Live Supabase

The explicitly approved setup is recorded as `activate_verified_supplier_purchasing`; the duplicate legacy category-read policy was removed separately. Public inventory reads remain enabled; direct anonymous/authenticated inventory writes are revoked in favor of guarded catalog and purchasing functions. Purchasing RLS checks verified admin app metadata, with auth lookups evaluated once per statement.

An authorized database transaction tested admin purchase creation with unchanged stock, duplicate creation, receipt twice with a single increment, manual addition twice with a single increment, and the adjustment audit record. Customer claims could neither read purchasing rows nor call stock/purchasing functions. Anonymous table/function access was denied. The transaction was rolled back. Final counts were **three suppliers, zero purchases, zero verification inventory rows**. No operational stock quantities or receipts were changed by the checks.

These database-role tests verify the live SQL and permissions, not a real production password/MFA sign-in. Sign-in browser tests use synthetic provider responses. Real recovery-email delivery and authenticator acceptance remain operator checks.

## Existing advisor findings

The post-activation advisor found no health issues. Function-execution warnings are expected for the guarded admin RPC entry points; both the guard definitions and customer/anonymous rejection were checked. Supabase still reports [leaked-password protection disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) and [duplicate permissive policies](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies) on the existing customer/order/staff tables. Their broader ownership and role design is outside this inventory change and remains listed in implementation status. This verification is not a full production security certification.
