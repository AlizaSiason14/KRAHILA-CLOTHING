-- Run with authorized Supabase SQL administration access after admin-operations.sql.
-- Approved 60% rule. Reconstructed history, not verified supplier invoices.
-- Delivered non-sample sales across all dates, grouped by UTC month and variant.
-- Qty = sold units; cost = 60% of weighted selling price; dates = first of month.
-- Supplier identity is unknown; the reserved inactive supplier records provenance.
-- received_at closes historical rows to prevent receipt RPC stock increments.
-- Never updates inventory or invokes stock/receipt RPCs. Reruns are insert-only.
begin;
lock table public.inventory in share mode;
create temporary table krahila_stock_before_import on commit drop as
select sku, qty from public.inventory;
insert into public.suppliers(id,name,email,active)
values ('00000000-0000-4000-8000-000000002027','Historical purchases · sales cost basis','sales-cost-basis@example.invalid',false)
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
  where o.id::text not like 'SAMPLE-%' and o.status = 'Delivered'
    and (item->>'qty')::integer > 0 and (item->>'unitPrice')::numeric >= 0
), grouped as (
  select month,sku,sum(quantity)::integer as quantity,
    round(sum(price*quantity)/sum(quantity)*0.60,2) as cost
  from source group by month,sku
)
insert into public.purchase_orders(id,supplier_id,sku,quantity,unit_cost,created_at,received_at)
select md5('krahila-reconstructed-purchase-v1:'||to_char(month,'YYYY-MM')||':'||sku)::uuid,
  '00000000-0000-4000-8000-000000002027',sku,quantity,cost,
  month at time zone 'UTC',month at time zone 'UTC'
from grouped on conflict (id) do nothing;
do $$ begin
  if exists (
    select 1 from krahila_stock_before_import b full join public.inventory i using (sku)
    where b.sku is null or i.sku is null or b.qty is distinct from i.qty
  ) then
    raise exception 'History import changed stock; transaction rolled back';
  end if;
end $$;
commit;
-- Verify the imported historical rows. Unmatched/deleted variants are skipped.
select count(*) as historical_purchases from public.purchase_orders
where supplier_id = '00000000-0000-4000-8000-000000002027';
