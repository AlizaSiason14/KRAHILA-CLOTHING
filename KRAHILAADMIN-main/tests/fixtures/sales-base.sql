
create role anon; create role authenticated;
create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
grant usage on schema auth to anon,authenticated;
insert into auth.users values ('00000000-0000-4000-8000-000000000001','one@example.invalid',now()),('00000000-0000-4000-8000-000000000002','two@example.invalid',now()),('00000000-0000-4000-8000-000000000099','admin@example.invalid',now());
create table products(id text primary key,category text default 'Tops',name text,price numeric,sizes text[],colors text[],image text);
insert into products(id,name,price,sizes,colors,image) values('p1','Test shirt',100,array['S','M'],array['Green','Blue'],'');
create table inventory(sku text primary key,product_id text,product_name text,size text,color text,warehouse text,qty integer check(qty>=0),reorder_level integer,image text);
insert into inventory values('S-G','p1','Test shirt','S','Green','Main',10,2,''),('M-B','p1','Test shirt','M','Blue','Main',1,2,'');
create table orders(id text primary key,customer_name text,customer_email text,shipping_address text,phone text,items jsonb,subtotal numeric,tax numeric,total numeric,payment_method text,status text,channel text,created_at timestamptz);
insert into orders values('legacy','Legacy','one@example.invalid','','','[]',10,0,10,'Demo','Pending','Online',now());
alter table orders enable row level security;
grant select,insert,update on orders to anon,authenticated;
create policy legacy_public on orders using(true) with check(true);
create table store_settings(id text primary key,tax_rate numeric); insert into store_settings values('default',12);
grant select on inventory,products to anon,authenticated;
