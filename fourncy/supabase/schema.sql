create table public.users(id uuid primary key references auth.users on delete cascade, plan text not null default 'free');
create table public.integrations(id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users on delete cascade,
  provider text not null, secret text not null, status text not null default 'nao_testada', unique(user_id,provider));
create table public.products(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references public.users on delete cascade,
  name text not null, cost numeric not null check(cost>=0), shipping numeric not null default 0 check(shipping>=0), stock int not null default 0);
create table public.orders(id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users on delete cascade,
  product_id uuid references public.products, external_id text unique, status text default 'novo', tracking text, created_at timestamptz default now());
alter table public.users enable row level security;
alter table public.integrations enable row level security; -- sem policy: só o servidor acessa
alter table public.products enable row level security;
alter table public.orders enable row level security;
create policy u on public.users for select using (id=auth.uid());
create policy p on public.products for all using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy o on public.orders for select using (user_id=auth.uid());
create function public.new_user() returns trigger language plpgsql security definer set search_path=public as
$$ begin insert into public.users(id) values(new.id); return new; end $$;
create trigger on_signup after insert on auth.users for each row execute function public.new_user();
