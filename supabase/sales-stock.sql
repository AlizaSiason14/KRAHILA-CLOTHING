-- Shared operational sales. Existing order totals/items and stock are not rewritten.
begin;
alter table public.orders add column if not exists customer_id uuid references auth.users(id) on delete set null;
alter table public.orders add column if not exists request_payload jsonb;
alter table public.orders add column if not exists stock_applied boolean not null default false;
alter table public.orders add column if not exists stock_released boolean not null default false;
create index if not exists orders_customer_id_created on public.orders(customer_id,created_at desc);
create table if not exists public.order_stock_movements (
  order_id text not null references public.orders(id),
  sku text not null,
  product_id text not null,
  quantity integer not null check(quantity>0),
  primary key(order_id,sku)
);
alter table public.orders enable row level security;
alter table public.order_stock_movements enable row level security;
-- Remove old development policies, including public reads and inserts.
do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='orders' loop
    execute format('drop policy %I on public.orders',p.policyname);
  end loop;
end $$;
revoke all on public.orders,public.order_stock_movements from public,anon,authenticated;
revoke update(status) on public.orders from public,anon,authenticated;
grant select,insert on public.orders to authenticated;
create policy sales_orders_read on public.orders for select to authenticated using (
  (select auth.uid()) is not null and
  (customer_id=(select auth.uid()) or coalesce((select auth.jwt())->'app_metadata'->>'role','')='admin')
);
-- Preserve the explicit admin sample importer; operational orders must use the RPC.
create policy sales_samples_insert on public.orders for insert to authenticated with check (
  coalesce((select auth.jwt())->'app_metadata'->>'role','')='admin' and
  id like 'SAMPLE-%' and customer_id is null and request_payload is null and not stock_applied and not stock_released
);

create or replace function public.create_sales_order(request_id uuid, requested_items jsonb, details jsonb)
returns public.orders language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := coalesce(auth.jwt()->'app_metadata'->>'role','')='admin';
  v_channel text := details->>'channel';
  v_id text; v_email text; v_owner uuid;
  v_request jsonb; v_lines jsonb := '[]'; v_saved_items jsonb := '[]';
  v_line jsonb; v_product public.products; v_inventory public.inventory; v_saved public.orders;
  v_remaining integer; v_take integer; v_subtotal numeric := 0; v_tax numeric := 0; v_delivery numeric := 0; v_rate numeric;
  v_key text;
begin
  if v_uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
    raise exception 'Sign in before placing an order' using errcode='42501';
  end if;
  if request_id is null or jsonb_typeof(details) is distinct from 'object' or
     v_channel is null or v_channel not in ('Online','POS') or (v_channel='POS' and not v_admin) then
    raise exception 'Invalid order channel' using errcode='42501';
  end if;
  if jsonb_typeof(requested_items) is distinct from 'array' or jsonb_array_length(requested_items) not between 1 and 100 then
    raise exception 'Choose between 1 and 100 stock variants' using errcode='22023';
  end if;
  foreach v_key in array array['customerName','shippingAddress','phone','paymentMethod'] loop
    if jsonb_typeof(details->v_key) is distinct from 'string' or length(btrim(details->>v_key))=0 or length(details->>v_key)>500 then
      raise exception 'Invalid order contact or payment details' using errcode='22023';
    end if;
  end loop;
  if v_channel='Online' then
    v_email := auth.jwt()->>'email'; v_owner := v_uid;
    if coalesce(v_email,'')='' then raise exception 'Verified customer email required' using errcode='42501'; end if;
    if details->>'paymentMethod' not in ('Demo · GCash','Demo · Credit / debit card','Demo · Cash on delivery') then
      raise exception 'Invalid demo payment method' using errcode='22023';
    end if;
  else
    v_email := coalesce(details->>'customerEmail','');
    if length(v_email)>254 then raise exception 'Invalid customer email' using errcode='22023'; end if;
    select u.id into v_owner from auth.users u where lower(u.email)=lower(v_email) and u.email_confirmed_at is not null;
  end if;
  for v_line in select value from jsonb_array_elements(requested_items) loop
    if jsonb_typeof(v_line) is distinct from 'object' or
       jsonb_typeof(v_line->'productId') is distinct from 'string' or
       coalesce(length(v_line->>'productId'),0) not between 1 and 200 or
       jsonb_typeof(v_line->'size') is distinct from 'string' or coalesce(length(v_line->>'size'),0) not between 1 and 100 or
       jsonb_typeof(v_line->'color') is distinct from 'string' or coalesce(length(v_line->>'color'),0) not between 1 and 100 or
       jsonb_typeof(v_line->'qty') is distinct from 'number' then
      raise exception 'Each order line requires a product, size, color and whole quantity' using errcode='22023';
    end if;
    if (v_line->>'qty')::numeric not between 1 and 100 or trunc((v_line->>'qty')::numeric)<>(v_line->>'qty')::numeric then
      raise exception 'Quantity must be a whole number between 1 and 100' using errcode='22023';
    end if;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('productId',v_line->>'productId','size',v_line->>'size','color',v_line->>'color','qty',(v_line->>'qty')::integer));
  end loop;
  if (select count(*) from (select distinct value->>'productId',value->>'size',value->>'color' from jsonb_array_elements(v_lines)) x) <> jsonb_array_length(v_lines) then
    raise exception 'Combine repeated variants before checkout' using errcode='22023';
  end if;
  select jsonb_agg(value order by value->>'productId',value->>'size',value->>'color') into v_lines from jsonb_array_elements(v_lines);
  v_request := jsonb_build_object('items',v_lines,'channel',v_channel,'email',v_email,
    'name',btrim(details->>'customerName'),'address',btrim(details->>'shippingAddress'),
    'phone',btrim(details->>'phone'),'payment',btrim(details->>'paymentMethod'));
  v_id := 'SALE-'||v_uid::text||'-'||request_id::text;
  perform pg_advisory_xact_lock(hashtextextended(v_id,4));
  select * into v_saved from public.orders where id=v_id;
  if found then
    if v_saved.request_payload is distinct from v_request then
      raise exception 'This order reference already has different details; check your orders' using errcode='23505';
    end if;
    return v_saved;
  end if;
  -- All sales, receipts and catalog writes take product locks in the same order.
  for v_key in select distinct value->>'productId' from jsonb_array_elements(v_lines) order by 1 loop
    perform pg_advisory_xact_lock(hashtextextended(v_key,0));
  end loop;
  for v_line in select value from jsonb_array_elements(v_lines) loop
    select * into v_product from public.products where id=v_line->>'productId';
    if not found or not (v_line->>'size'=any(v_product.sizes)) or not (v_line->>'color'=any(v_product.colors)) then
      raise exception 'The selected size or color is no longer available' using errcode='22023';
    end if;
    if v_product.price is null or v_product.price<0 or v_product.price::text in ('NaN','Infinity','-Infinity') then
      raise exception 'Product price is unavailable' using errcode='22023';
    end if;
    v_remaining := (v_line->>'qty')::integer;
    for v_inventory in select * from public.inventory i where i.product_id=v_product.id and i.size=v_line->>'size' and i.color=v_line->>'color' order by i.sku for update loop
      v_take := least(v_remaining,v_inventory.qty);
      if v_take>0 then
        update public.inventory set qty=qty-v_take where sku=v_inventory.sku;
        v_saved_items := v_saved_items || jsonb_build_array(jsonb_build_object(
          'productId',v_product.id,'sku',v_inventory.sku,'name',v_product.name,'size',v_inventory.size,'color',v_inventory.color,
          'qty',v_take,'unitPrice',v_product.price,'image',coalesce(v_product.image,'')));
        v_subtotal := v_subtotal + v_take*v_product.price;
        v_remaining := v_remaining-v_take;
      end if;
      exit when v_remaining=0;
    end loop;
    if v_remaining>0 then
      raise exception 'Insufficient stock for % (% / %). Refresh your bag and choose an available quantity.',v_product.name,v_line->>'size',v_line->>'color' using errcode='P0001';
    end if;
  end loop;
  v_subtotal := round(v_subtotal,2);
  -- Preserve existing channel tax rules; online demo checkout includes delivery.
  if v_channel='POS' then
    select tax_rate into v_rate from public.store_settings where id='default';
    v_tax := round(v_subtotal*coalesce(v_rate,12)/100,2);
  elsif v_subtotal<2500 then v_delivery := 180;
  end if;
  insert into public.orders(id,customer_id,customer_name,customer_email,shipping_address,phone,items,subtotal,tax,total,payment_method,status,channel,created_at,request_payload,stock_applied)
  values(v_id,v_owner,btrim(details->>'customerName'),v_email,btrim(details->>'shippingAddress'),btrim(details->>'phone'),v_saved_items,
    v_subtotal,v_tax,v_subtotal+v_tax+v_delivery,btrim(details->>'paymentMethod'),case when v_channel='POS' then 'Delivered' else 'Pending' end,v_channel,now(),v_request,true)
  returning * into v_saved;
  insert into public.order_stock_movements(order_id,sku,product_id,quantity)
    select v_id,value->>'sku',value->>'productId',sum((value->>'qty')::integer) from jsonb_array_elements(v_saved_items) group by value->>'sku',value->>'productId';
  return v_saved;
end $$;

create or replace function public.set_sales_order_status(order_id text, new_status text)
returns public.orders language plpgsql security definer set search_path='' as $$
declare v_order public.orders; v_product_id text; v_movement record;
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','')<>'admin' then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if new_status is null or new_status not in ('Pending','Processing','Shipped','Delivered','Voided') then raise exception 'Invalid order status' using errcode='22023'; end if;
  select * into v_order from public.orders o where o.id=order_id for update;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
  if v_order.status='Voided' and new_status<>'Voided' then raise exception 'A voided order cannot be reopened; create a new order' using errcode='22023'; end if;
  if new_status='Voided' and v_order.stock_applied and not v_order.stock_released then
    for v_product_id in select distinct m.product_id from public.order_stock_movements m where m.order_id=v_order.id order by 1 loop
      perform pg_advisory_xact_lock(hashtextextended(v_product_id,0));
    end loop;
    for v_movement in select * from public.order_stock_movements m where m.order_id=v_order.id order by m.sku loop
      update public.inventory set qty=qty+v_movement.quantity where sku=v_movement.sku;
      if not found then raise exception 'Cannot restore missing stock variant' using errcode='P0002'; end if;
    end loop;
    v_order.stock_released := true;
  end if;
  update public.orders o set status=new_status,stock_released=v_order.stock_released where o.id=v_order.id returning * into v_order;
  return v_order;
end $$;
revoke all on function public.create_sales_order(uuid,jsonb,jsonb) from public,anon;
revoke all on function public.set_sales_order_status(text,text) from public,anon;
grant execute on function public.create_sales_order(uuid,jsonb,jsonb),public.set_sales_order_status(text,text) to authenticated;
commit;
