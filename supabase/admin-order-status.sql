-- Independent compatibility fix for the currently deployed admin update flow.
-- Does not set any order status or change inventory. Superseded by sales-stock.sql.
begin;
alter table public.orders enable row level security;
revoke update on public.orders from public, anon, authenticated;
grant select on public.orders to authenticated;
grant update(status) on public.orders to authenticated;
drop policy if exists admin_order_status_update on public.orders;
create policy admin_order_status_update on public.orders for update to authenticated
  using ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','')='admin')
  with check ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','')='admin'
    and status in ('Pending','Processing','Shipped','Delivered','Voided'));
commit;
