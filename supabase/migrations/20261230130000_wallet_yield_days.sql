-- Rendimientos diarios pendientes y confirmados día a día por billetera.

begin;

alter table public.wallets
  add column if not exists yield_started_at date;

update public.wallets
set yield_started_at = coalesce(yield_started_at, updated_at::date, created_at::date, current_date)
where yield_mode <> 'none'
  and yield_started_at is null;

create table if not exists public.wallet_yield_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  wallet_id uuid not null references public.wallets(id) on delete cascade,
  yield_date date not null,
  status text not null check (status in ('confirmed', 'skipped')),
  estimated_amount numeric(14, 2),
  confirmed_amount numeric(14, 2),
  tna_applied numeric(6, 2),
  transaction_id uuid references public.transactions(id) on delete set null,
  resolved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint wallet_yield_days_wallet_date_unique unique (wallet_id, yield_date)
);

create index if not exists wallet_yield_days_user_wallet_date_idx
  on public.wallet_yield_days (user_id, wallet_id, yield_date desc);

create index if not exists wallet_yield_days_tx_idx
  on public.wallet_yield_days (transaction_id)
  where transaction_id is not null;

alter table public.wallet_yield_days enable row level security;

drop policy if exists "Users can view their own wallet yield days" on public.wallet_yield_days;
create policy "Users can view their own wallet yield days"
  on public.wallet_yield_days for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own wallet yield days" on public.wallet_yield_days;
create policy "Users can insert their own wallet yield days"
  on public.wallet_yield_days for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.wallets w
      where w.id = wallet_id and w.user_id = (select auth.uid())
    )
    and (
      transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can update their own wallet yield days" on public.wallet_yield_days;
create policy "Users can update their own wallet yield days"
  on public.wallet_yield_days for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.wallets w
      where w.id = wallet_id and w.user_id = (select auth.uid())
    )
    and (
      transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can delete their own wallet yield days" on public.wallet_yield_days;
create policy "Users can delete their own wallet yield days"
  on public.wallet_yield_days for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
