-- Apply through an authorized Supabase SQL session.
-- Add authorized staff auth.users IDs to app_admins through that SQL session.
-- Existing products, orders, customers, and staff tables are preserved.
begin;

create table public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.app_admins enable row level security;
grant select on public.app_admins to authenticated;
create policy admin_self on public.app_admins for select to authenticated
  using (user_id = (select auth.uid()));

create table public.categories (
  name text primary key check (length(btrim(name)) between 1 and 60)
);
create unique index categories_name_unique on public.categories (lower(name));

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 200),
  email text not null default '',
  phone text not null default '',
  address text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.inventory (
  sku text primary key,
  product_id text not null,
  product_name text not null,
  size text not null,
  color text not null,
  warehouse text not null,
  qty integer not null default 0 check (qty >= 0),
  reorder_level integer not null default 15 check (reorder_level >= 0),
  image text not null default ''
);

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  sku text not null references public.inventory(sku),
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  created_at timestamptz not null default now(),
  received_at timestamptz
);
create index purchase_orders_supplier on public.purchase_orders(supplier_id);
create index purchase_orders_created on public.purchase_orders(created_at);

alter table public.categories enable row level security;
alter table public.suppliers enable row level security;
alter table public.inventory enable row level security;
alter table public.purchase_orders enable row level security;

grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;
grant select, insert, update on public.suppliers to authenticated;
grant select, insert, update on public.inventory to authenticated;
grant select, insert on public.purchase_orders to authenticated;

create policy categories_read on public.categories for select to anon, authenticated using (true);
create policy categories_manage on public.categories for all to authenticated
  using (exists (select 1 from public.app_admins where user_id = (select auth.uid())))
  with check (exists (select 1 from public.app_admins where user_id = (select auth.uid())));
create policy suppliers_manage on public.suppliers for all to authenticated
  using (exists (select 1 from public.app_admins where user_id = (select auth.uid())))
  with check (exists (select 1 from public.app_admins where user_id = (select auth.uid())));
create policy inventory_manage on public.inventory for all to authenticated
  using (exists (select 1 from public.app_admins where user_id = (select auth.uid())))
  with check (exists (select 1 from public.app_admins where user_id = (select auth.uid())));
create policy purchases_read on public.purchase_orders for select to authenticated
  using (exists (select 1 from public.app_admins where user_id = (select auth.uid())));
create policy purchases_create on public.purchase_orders for insert to authenticated
  with check (
    received_at is null
    and exists (select 1 from public.app_admins where user_id = (select auth.uid()))
    and exists (select 1 from public.suppliers where id = supplier_id and active)
  );

-- A receipt and its stock increase commit together. Row locking and received_at
-- make concurrent receipt attempts and retries safe.
create function public.receive_purchase(purchase_id uuid)
returns public.purchase_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  purchase public.purchase_orders;
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  select * into purchase from public.purchase_orders
    where id = purchase_id for update;
  if not found then
    raise exception 'Purchase order not found' using errcode = 'P0002';
  end if;
  if purchase.received_at is not null then
    return purchase;
  end if;

  update public.inventory set qty = qty + purchase.quantity where sku = purchase.sku;
  if not found then
    raise exception 'Inventory variant not found' using errcode = 'P0002';
  end if;
  update public.purchase_orders set received_at = now()
    where id = purchase_id returning * into purchase;
  return purchase;
end;
$$;
revoke all on function public.receive_purchase(uuid) from public, anon;
grant execute on function public.receive_purchase(uuid) to authenticated;

insert into public.categories(name) values
  ('Shirts'), ('Trousers'), ('Dresses'), ('Jackets'), ('Knitwear'), ('Denim'),
  ('Tops'), ('Apparel'), ('Outerwear'), ('Activewear'), ('Accessories');

commit;
