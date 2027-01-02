-- Categorías personalizadas con ícono y color de acento para transacciones.

begin;

create table if not exists public.transaction_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  name text not null,
  icon text not null default 'shopping-cart',
  color text not null default '#234E6B',
  created_at timestamptz not null default now()
);

create unique index if not exists transaction_categories_user_kind_name_uidx
  on public.transaction_categories (user_id, kind, lower(trim(name)));

create index if not exists transaction_categories_user_kind_idx
  on public.transaction_categories (user_id, kind, created_at desc);

alter table public.transaction_categories enable row level security;

drop policy if exists "Users can view their own transaction categories" on public.transaction_categories;
create policy "Users can view their own transaction categories"
  on public.transaction_categories for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own transaction categories" on public.transaction_categories;
create policy "Users can insert their own transaction categories"
  on public.transaction_categories for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own transaction categories" on public.transaction_categories;
create policy "Users can update their own transaction categories"
  on public.transaction_categories for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own transaction categories" on public.transaction_categories;
create policy "Users can delete their own transaction categories"
  on public.transaction_categories for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
