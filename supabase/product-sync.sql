alter table public.products add column if not exists images jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists color_hex text;
alter table public.products add column if not exists presentation jsonb not null default '{}'::jsonb;
alter table public.products enable row level security;
grant select on public.products to anon, authenticated;
create policy "Catalog is publicly readable" on public.products for select to anon, authenticated using (true);

create or replace function public.save_catalog_product(product jsonb, variants jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.products; v public.inventory;
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'An authenticated admin account is required' using errcode = '42501';
  end if;
  if jsonb_typeof(product) <> 'object' or jsonb_typeof(variants) <> 'array' then
    raise exception 'Invalid catalog data';
  end if;
  p := jsonb_populate_record(null::public.products, product);
  if p.id is null or length(p.id) > 200 or coalesce(trim(p.name),'') = '' or coalesce(trim(p.category),'') = ''
     or p.price is null or p.price < 0 or p.price::text in ('NaN','Infinity','-Infinity')
     or coalesce(cardinality(p.sizes),0) = 0 or coalesce(cardinality(p.colors),0) = 0
     or jsonb_typeof(coalesce(p.images,'[]'::jsonb)) <> 'array' then
    raise exception 'Invalid product details';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p.id,0));
  insert into public.products(id,sku_prefix,name,category,price,description,material,image,images,color_hex,detail_image,sizes,colors,badge)
  values(p.id,p.sku_prefix,p.name,p.category,p.price,p.description,p.material,p.image,coalesce(p.images,'[]'::jsonb),p.color_hex,p.detail_image,p.sizes,p.colors,p.badge)
  on conflict (id) do update set sku_prefix=excluded.sku_prefix,name=excluded.name,category=excluded.category,
    price=excluded.price,description=excluded.description,material=excluded.material,image=excluded.image,
    images=excluded.images,color_hex=excluded.color_hex,detail_image=excluded.detail_image,
    sizes=excluded.sizes,colors=excluded.colors,badge=excluded.badge;
  for v in select * from jsonb_populate_recordset(null::public.inventory,variants) loop
    if v.product_id is distinct from p.id or v.qty is null or v.qty < 0
       or coalesce(trim(v.warehouse),'') = '' or not v.size = any(p.sizes) or not v.color = any(p.colors) then
      raise exception 'Invalid inventory variant';
    end if;
    if exists(select 1 from public.inventory where sku=v.sku and product_id<>p.id) then
      raise exception 'SKU belongs to another product';
    end if;
    insert into public.inventory(sku,product_id,product_name,size,color,warehouse,qty,reorder_level,image)
    values(v.sku,p.id,p.name,v.size,v.color,v.warehouse,v.qty,coalesce(v.reorder_level,15),coalesce(v.image,''))
    on conflict (sku) do update set product_name=excluded.product_name,size=excluded.size,color=excluded.color,
      warehouse=excluded.warehouse,qty=excluded.qty,reorder_level=excluded.reorder_level,image=excluded.image,updated_at=now();
  end loop;
end;
$$;
create or replace function public.delete_catalog_product(product_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then
    raise exception 'An authenticated admin account is required' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(product_id,0));
  delete from public.inventory where inventory.product_id=delete_catalog_product.product_id;
  delete from public.products where id=product_id;
end;
$$;
revoke all on function public.save_catalog_product(jsonb,jsonb) from public, anon;
revoke all on function public.delete_catalog_product(text) from public, anon;
grant execute on function public.save_catalog_product(jsonb,jsonb) to authenticated;
grant execute on function public.delete_catalog_product(text) to authenticated;

insert into public.products(id,sku_prefix,name,category,price,description,material,image,detail_image,sizes,colors,badge,presentation)
select id,sku_prefix,name,category,price,description,material,image,detail_image,sizes,colors,badge,coalesce(presentation,'{}'::jsonb) from jsonb_populate_recordset(null::public.products, $seed$[{"id": "1", "sku_prefix": "WEB-1", "name": "Relaxed Linen Shirt", "category": "Tops", "price": 1890, "image": "/assets/linen-ivory.jpg", "sizes": ["XS", "S", "M", "L", "XL"], "colors": ["Ivory", "Sand", "Sage"], "badge": "New", "presentation": {"audience": "Female", "rating": 4.9, "reviewCount": 84, "review": {"quote": "The linen feels beautifully soft and the relaxed cut still looks polished after a full day.", "author": "Mika R.", "location": "Quezon City"}}}, {"id": "2", "sku_prefix": "WEB-2", "name": "Heritage Shearling Jacket", "category": "Outerwear", "price": 3490, "image": "/assets/shearling-chestnut.jpg", "sizes": ["XS", "S", "M", "L", "XL"], "colors": ["Chestnut", "Espresso", "Black"], "badge": "Sale", "presentation": {"audience": "Male", "rating": 4.8, "reviewCount": 126, "review": {"quote": "Warm without feeling bulky. The cut sits cleanly over a knit and the finish feels genuinely premium.", "author": "Marco L.", "location": "Makati City"}}}, {"id": "3", "sku_prefix": "WEB-3", "name": "Denim Workwear Jacket", "category": "Outerwear", "price": 2790, "image": "/assets/workwear-indigo.jpg", "sizes": ["XS", "S", "M", "L", "XL"], "colors": ["Indigo", "Washed black", "Ecru"], "badge": "Bestseller", "presentation": {"audience": "Male", "rating": 4.9, "reviewCount": 98, "review": {"quote": "The denim has the right weight and structure. It is an easy everyday layer that gets better with wear.", "author": "Theo A.", "location": "Makati City"}}}, {"id": "4", "sku_prefix": "WEB-4", "name": "Oversized Everyday Hoodie", "category": "Tops", "price": 1890, "image": "/assets/hoodie-sage.jpg", "sizes": ["XS", "S", "M", "L", "XL"], "colors": ["Sage", "Oat", "Charcoal"], "badge": "New", "presentation": {"audience": "Teenager", "rating": 4.7, "reviewCount": 63, "review": {"quote": "The oversized fit is exactly right and the inside is really soft. It has become my everyday hoodie.", "author": "Bea C.", "location": "Pasig City"}}}, {"id": "5", "sku_prefix": "WEB-5", "name": "Bias Cut Midi Dress", "category": "Dresses", "price": 2990, "image": "/assets/dress-black.jpg", "sizes": ["XS", "S", "M", "L", "XL"], "colors": ["Black", "Pearl", "Burgundy"], "badge": null, "presentation": {"audience": "Female", "rating": 4.9, "reviewCount": 71, "review": {"quote": "The drape is so flattering and effortless. I wore it to dinner and felt comfortable all evening.", "author": "Camille S.", "location": "Cebu City"}}}, {"id": "6", "sku_prefix": "WEB-6", "name": "Organic Cotton Baby Romper", "category": "Onesies", "price": 890, "image": "/assets/romper-oat.jpg", "sizes": ["XS", "S", "M", "L", "XL"], "colors": ["Oat", "Chalk", "Sky"], "badge": "New", "presentation": {"audience": "Baby", "rating": 4.8, "reviewCount": 57, "review": {"quote": "The cotton is incredibly soft, the snaps make changes easy, and it washes beautifully.", "author": "Nina P.", "location": "Taguig City"}}}, {"id": "7", "sku_prefix": "WEB-7", "name": "Relaxed Cotton Overshirt", "category": "Tops", "price": 1690, "image": "/assets/overshirt-cream.jpg", "sizes": ["XS", "S", "M", "L", "XL"], "colors": ["Cream", "Stone", "Navy"], "badge": null, "presentation": {"audience": "Teenager", "rating": 4.7, "reviewCount": 112, "review": {"quote": "It works open over a tee or buttoned up. The relaxed fit looks good without feeling too formal.", "author": "Luis G.", "location": "Bacolod City"}}}, {"id": "8", "sku_prefix": "WEB-8", "name": "Soft Knit Baby Set", "category": "Sets", "price": 1290, "image": "/assets/baby-set-sage.jpg", "sizes": ["XS", "S", "M", "L", "XL"], "colors": ["Sage", "Oat", "Rose"], "badge": "Limited", "presentation": {"audience": "Baby", "rating": 4.8, "reviewCount": 76, "review": {"quote": "The knit is soft against sensitive skin and the two-piece set makes dressing very easy.", "author": "Iris M.", "location": "Manila"}}}, {"id": "prod-trench", "sku_prefix": "TL-CT", "name": "Chelsea Wool Trench", "category": "Outerwear", "price": 1240, "description": "Double-breasted tailored trench crafted from heavyweight Huddersfield Melton wool with horn buttons and storm flap.", "material": "Premium Heavy-Weight Melton Wool", "image": "b3cb1.png", "detail_image": "71662.png", "sizes": ["XS", "S", "M", "L"], "colors": ["Emerald Green", "Charcoal Slate", "Camel Tan"], "badge": "Signature"}, {"id": "prod-shearling", "sku_prefix": "TL-SJ", "name": "Suede Shearling Jacket", "category": "Outerwear", "price": 1850, "description": "Supple lambskin suede exterior lined with dense curly shearling for structured warmth and clean architectural drape.", "material": "100% Spanish Lambskin Shearling", "image": "654f4.png", "sizes": ["S", "M", "L", "XL"], "colors": ["Chestnut Suede", "Espresso"], "badge": "Limited"}, {"id": "prod-denim", "sku_prefix": "TL-DN", "name": "Selvage Denim Utility Jacket", "category": "Denim", "price": 680, "description": "14oz Japanese rope-dyed selvage denim jacket featuring pleated front utility pockets and reinforced copper hardware.", "material": "14oz Kuroki Mill Selvage Denim", "image": "faf81.png", "detail_image": "b1660.png", "sizes": ["XS", "S", "M", "L"], "colors": ["Indigo", "Washed Slate"], "badge": "Bestseller"}, {"id": "prod-cashmere", "sku_prefix": "TL-SW", "name": "Merino Knit Cashmere", "category": "Tops", "price": 490, "description": "Fine-gauge Scottish cashmere and superfine merino blend crew knit with ribbed cuffs and breathable thermal loft.", "material": "70% Merino Wool \u00b7 30% Cashmere", "image": "285d2.png", "sizes": ["XS", "S", "M", "L"], "colors": ["Chalk White", "Charcoal Slate"]}, {"id": "prod-boxshirt", "sku_prefix": "TL-SH", "name": "Heavyweight Box Shirt", "category": "Tops", "price": 320, "description": "Structured boxy overshirt cut from brushed organic cotton twill with concealed placket and felled seams.", "material": "340gsm Organic Cotton Twill", "image": "5bbb2.png", "sizes": ["S", "M", "L", "XL"], "colors": ["Slate Gray", "Chalk White"]}, {"id": "prod-overcoat", "sku_prefix": "TL-OC", "name": "Tailored Wool Overcoat", "category": "Outerwear", "price": 980, "description": "Single-breasted full-length overcoat with notch lapels, cupro lining, and balanced shoulder construction.", "material": "100% Virgin Wool Gabardine", "image": "b921c.png", "sizes": ["S", "M", "L"], "colors": ["Emerald Green", "Slate Gray"]}]$seed$::jsonb) on conflict (id) do nothing;
