-- rode depois do schema.sql
alter table public.orders drop constraint if exists orders_product_id_fkey;
alter table public.orders drop constraint if exists orders_external_id_key;
alter table public.orders alter column product_id type text,
  alter column user_id set default auth.uid(),
  add column customer text, add column product_name text, add column qty int not null default 1 check(qty>0),
  add column price numeric not null default 0, add column channel text,
  add constraint orders_user_ext unique(user_id,external_id);
alter table public.products alter column id drop default;
alter table public.products alter column id type text;
alter table public.products alter column id set default gen_random_uuid()::text,
  alter column cost set default 0,
  add column sku text, add column category text, add column price numeric not null default 0;
drop policy o on public.orders;
create policy o on public.orders for all using (user_id=auth.uid()) with check (user_id=auth.uid());
create table public.user_state(user_id uuid primary key default auth.uid() references auth.users on delete cascade, data jsonb not null default '{}');
alter table public.user_state enable row level security;
create policy s on public.user_state for all using (user_id=auth.uid()) with check (user_id=auth.uid());
