begin;
create table public.categories (
 name text primary key check(length(btrim(name)) between 1 and 60)
);
create unique index categories_name_unique on public.categories(lower(name));
alter table public.categories enable row level security;
revoke all on public.categories from anon, authenticated;
grant select on public.categories to anon, authenticated;
grant insert on public.categories to authenticated;
create policy categories_read on public.categories for select to anon, authenticated using(true);
create policy categories_admin_create on public.categories for insert to authenticated
 with check ((select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role','')='admin');
create function public.save_catalog_category(category_name text)
returns text language plpgsql security invoker set search_path='' as $$
declare saved text;
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then
   raise exception 'Administrator access required' using errcode='42501';
 end if;
 if category_name is null or length(btrim(category_name)) not between 1 and 60 then
   raise exception 'Enter a category of up to 60 characters';
 end if;
 insert into public.categories(name) values(btrim(category_name))
   on conflict(lower(name)) do nothing returning name into saved;
 if saved is null then
   select name into saved from public.categories where lower(name)=lower(btrim(category_name));
 end if;
 return saved;
end;
$$;
revoke all on function public.save_catalog_category(text) from public, anon;
grant execute on function public.save_catalog_category(text) to authenticated;
insert into public.categories(name)
 select distinct btrim(category) from public.products where length(btrim(category)) between 1 and 60
 on conflict(lower(name)) do nothing;
notify pgrst, 'reload schema';
commit;
