-- Run in the Supabase SQL Editor after admin-operations.sql.
-- Historical SAMPLE records only: never calls receipt RPCs or changes inventory.
-- Source: non-void SAMPLE sales, Feb–Sep 2026, grouped by UTC month and variant.
-- Assumptions: quantity equals units sold; unit cost = 60% of weighted sale price;
-- purchase and receipt dates are the first of the sale month; supplier is fictional.
begin;
insert into public.suppliers(id,name,email,active)
values ('00000000-0000-4000-8000-000000002026','SAMPLE · Historical apparel supplier','sample-supplier@example.invalid',false)
on conflict (id) do nothing;
with source as (
  select date_trunc('month', o.created_at at time zone 'UTC') as month,
    v.sku, (item->>'qty')::integer as quantity,
    (item->>'unitPrice')::numeric as price
  from public.orders o
  cross join lateral jsonb_array_elements(o.items::jsonb) item
  cross join lateral (
    select i.sku from public.inventory i
    where i.product_id::text = item->>'productId'
      and i.size = item->>'size' and i.color = item->>'color'
    order by i.sku limit 1
  ) v
  where o.id::text like 'SAMPLE-%' and o.status <> 'Voided'
    and o.created_at >= '2026-02-01T00:00:00Z' and o.created_at < '2026-10-01T00:00:00Z'
    and (item->>'qty')::integer > 0 and (item->>'unitPrice')::numeric >= 0
), grouped as (
  select month,sku,sum(quantity)::integer as quantity,
    round(sum(price*quantity)/sum(quantity)*0.60,2) as cost
  from source group by month,sku
)
insert into public.purchase_orders(id,supplier_id,sku,quantity,unit_cost,created_at,received_at)
select md5('krahila-sample-purchase-v1:'||to_char(month,'YYYY-MM')||':'||sku)::uuid,
  '00000000-0000-4000-8000-000000002026',sku,quantity,cost,
  month at time zone 'UTC',month at time zone 'UTC'
from grouped on conflict (id) do nothing;
commit;
-- Verify the imported historical rows. Unmatched/deleted variants are skipped.
select count(*) as sample_purchases from public.purchase_orders
where supplier_id = '00000000-0000-4000-8000-000000002026';
