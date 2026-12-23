-- Apply with an authorized Supabase SQL administration connection.
-- Requires the existing public.inventory and public.products tables.
-- Safe to rerun. Uses the same verified app_metadata.role as catalog RPCs.
begin;

create table if not exists public.categories (
  name text primary key check (length(btrim(name)) between 1 and 60)
);
create unique index if not exists categories_name_unique on public.categories (lower(name));
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 200),
  email text not null default '', phone text not null default '', address text not null default '',
  active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  sku text not null references public.inventory(sku),
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  created_at timestamptz not null default now(), received_at timestamptz
);
create index if not exists purchase_orders_supplier on public.purchase_orders(supplier_id);
create index if not exists purchase_orders_created on public.purchase_orders(created_at);
create table if not exists public.inventory_adjustments (
  id uuid primary key,
  sku text not null,
  quantity integer not null check (quantity > 0),
  created_by uuid not null,
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;
alter table public.suppliers enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.inventory_adjustments enable row level security;
-- Supabase projects can have broad default table grants. Restrict new operational tables explicitly.
revoke all on public.categories, public.suppliers, public.purchase_orders, public.inventory_adjustments from anon, authenticated;
grant select on public.categories to anon, authenticated;
grant select, insert, update on public.suppliers to authenticated;
grant select on public.purchase_orders, public.inventory_adjustments to authenticated;
-- Purchase terms, receipt timestamps, and adjustment records are written only by RPCs.
-- Shared inventory remains readable by the storefront; stock writes require checked RPCs.
revoke insert, update, delete, truncate, references, trigger on public.inventory from public, anon, authenticated;
grant select on public.inventory to anon, authenticated;

drop policy if exists categories_read on public.categories;
drop policy if exists operations_categories_read on public.categories;
create policy operations_categories_read on public.categories for select to anon, authenticated using (true);
drop policy if exists operations_suppliers_admin on public.suppliers;
create policy operations_suppliers_admin on public.suppliers to authenticated
  using ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','') = 'admin')
  with check ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','') = 'admin');
drop policy if exists operations_suppliers_required on public.suppliers;
create policy operations_suppliers_required on public.suppliers as restrictive to authenticated
  using ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','') = 'admin')
  with check ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','') = 'admin');
drop policy if exists operations_purchases_read on public.purchase_orders;
create policy operations_purchases_read on public.purchase_orders for select to authenticated
  using ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','') = 'admin');
drop policy if exists operations_purchases_required on public.purchase_orders;
create policy operations_purchases_required on public.purchase_orders as restrictive to authenticated
  using ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','') = 'admin')
  with check ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','') = 'admin');
drop policy if exists operations_adjustments_read on public.inventory_adjustments;
create policy operations_adjustments_read on public.inventory_adjustments for select to authenticated
  using ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','') = 'admin');

create or replace function public.save_catalog_category(category_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare saved text;
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if category_name is null or length(btrim(category_name)) not between 1 and 60 then
    raise exception 'Enter a category of up to 60 characters';
  end if;
  insert into public.categories(name) values (btrim(category_name))
    on conflict (lower(name)) do update set name = categories.name returning name into saved;
  return saved;
end;
$$;

create or replace function public.create_purchase_order(
  purchase_id uuid, supplier_id uuid, variant_sku text, quantity integer, unit_cost numeric
) returns public.purchase_orders language plpgsql security definer set search_path = '' as $$
declare saved public.purchase_orders;
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if purchase_id is null or quantity is null or quantity <= 0 or unit_cost is null or unit_cost < 0
     or unit_cost::text in ('NaN','Infinity','-Infinity') then
    raise exception 'Invalid purchase quantity or cost';
  end if;
  -- Locks serialize retries and supplier deactivation during creation.
  perform pg_advisory_xact_lock(hashtextextended(purchase_id::text, 1));
  select * into saved from public.purchase_orders where id = purchase_id;
  if found then
    if saved.supplier_id is distinct from supplier_id or saved.sku is distinct from variant_sku
       or saved.quantity is distinct from quantity or saved.unit_cost is distinct from round(unit_cost,2) then
      raise exception 'Purchase ID is already used for different terms';
    end if;
    return saved;
  end if;
  perform 1 from public.suppliers s where s.id = supplier_id and s.active for share;
  if not found then raise exception 'Choose an active supplier'; end if;
  perform 1 from public.inventory where sku = variant_sku;
  if not found then raise exception 'Inventory variant not found'; end if;
  insert into public.purchase_orders(id,supplier_id,sku,quantity,unit_cost)
    values(purchase_id,supplier_id,variant_sku,quantity,round(unit_cost,2)) returning * into saved;
  return saved;
end;
$$;

create or replace function public.receive_purchase(purchase_id uuid)
returns public.purchase_orders language plpgsql security definer set search_path = '' as $$
declare purchase public.purchase_orders; product_id text;
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into purchase from public.purchase_orders where id = purchase_id for update;
  if not found then raise exception 'Purchase order not found' using errcode = 'P0002'; end if;
  if purchase.received_at is not null then return purchase; end if;
  select i.product_id into product_id from public.inventory i where sku = purchase.sku;
  if not found then raise exception 'Inventory variant not found' using errcode = 'P0002'; end if;
  -- Coordinate with save_catalog_product / delete_catalog_product.
  perform pg_advisory_xact_lock(hashtextextended(product_id,0));
  update public.inventory set qty = qty + purchase.quantity where sku = purchase.sku;
  if not found then raise exception 'Inventory variant not found' using errcode = 'P0002'; end if;
  update public.purchase_orders set received_at = now() where id = purchase_id returning * into purchase;
  return purchase;
end;
$$;

create or replace function public.add_inventory_stock(variant_sku text, quantity integer, adjustment_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare product_id text; previous public.inventory_adjustments;
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if adjustment_id is null or quantity is null or quantity <= 0 then raise exception 'Enter a valid stock adjustment'; end if;
  perform pg_advisory_xact_lock(hashtextextended(adjustment_id::text,2));
  select * into previous from public.inventory_adjustments where id = adjustment_id;
  if found then
    if previous.sku is distinct from variant_sku or previous.quantity is distinct from quantity
       or previous.created_by is distinct from auth.uid() then
      raise exception 'Adjustment ID is already used for different terms';
    end if;
    return;
  end if;
  select i.product_id into product_id from public.inventory i where sku = variant_sku;
  if not found then raise exception 'Inventory variant not found' using errcode = 'P0002'; end if;
  perform pg_advisory_xact_lock(hashtextextended(product_id,0));
  update public.inventory set qty = qty + quantity where sku = variant_sku;
  if not found then raise exception 'Inventory variant not found' using errcode = 'P0002'; end if;
  insert into public.inventory_adjustments(id,sku,quantity,created_by)
    values(adjustment_id,variant_sku,quantity,auth.uid());
end;
$$;

revoke all on function public.save_catalog_category(text) from public, anon;
revoke all on function public.create_purchase_order(uuid,uuid,text,integer,numeric) from public, anon;
revoke all on function public.receive_purchase(uuid) from public, anon;
revoke all on function public.add_inventory_stock(text,integer,uuid) from public, anon;
grant execute on function public.save_catalog_category(text) to authenticated;
grant execute on function public.create_purchase_order(uuid,uuid,text,integer,numeric) to authenticated;
grant execute on function public.receive_purchase(uuid) to authenticated;
grant execute on function public.add_inventory_stock(text,integer,uuid) to authenticated;

insert into public.categories(name) values
  ('Shirts'),('Trousers'),('Dresses'),('Jackets'),('Knitwear'),('Denim'),('Tops'),('Apparel'),('Outerwear'),('Activewear'),('Accessories')
  on conflict (lower(name)) do nothing;
insert into public.categories(name)
  select distinct btrim(category) from public.products where length(btrim(category)) between 1 and 60
  on conflict (lower(name)) do nothing;
commit;
