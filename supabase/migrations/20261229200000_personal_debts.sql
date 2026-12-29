-- Deudas Personales (A cobrar / A pagar) y Pagos de Deuda libres multimoneda
-- fuera del ledger de transacciones.

begin;

-- ============================================================
-- 1. PERSONAL_DEBTS (Deudas Personales)
-- ============================================================
create table if not exists public.personal_debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  direction text not null check (direction in ('receivable', 'payable')),
  person_name text not null check (char_length(trim(person_name)) > 0),
  title text not null check (char_length(trim(title)) > 0),
  total_amount numeric(14, 2) not null check (total_amount > 0),
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  origin_date date not null,
  due_date date,
  status text not null default 'active' check (status in ('active', 'settled', 'forgiven')),
  forgiven_amount numeric(14, 2) not null default 0 check (forgiven_amount >= 0),
  forgiven_at timestamptz,
  initial_transaction_id uuid references public.transactions(id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_debts_user_status_idx
  on public.personal_debts (user_id, status, origin_date desc, created_at desc);

create index if not exists personal_debts_initial_tx_idx
  on public.personal_debts (initial_transaction_id)
  where initial_transaction_id is not null;

alter table public.personal_debts enable row level security;

drop policy if exists "Users can view their own personal debts" on public.personal_debts;
create policy "Users can view their own personal debts"
  on public.personal_debts for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own personal debts" on public.personal_debts;
create policy "Users can insert their own personal debts"
  on public.personal_debts for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      initial_transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = initial_transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can update their own personal debts" on public.personal_debts;
create policy "Users can update their own personal debts"
  on public.personal_debts for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      initial_transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = initial_transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can delete their own personal debts" on public.personal_debts;
create policy "Users can delete their own personal debts"
  on public.personal_debts for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 2. PERSONAL_DEBT_PAYMENTS (Pagos de Deuda libres multimoneda)
-- ============================================================
-- Al eliminar la transacción vinculada desde el historial, ON DELETE CASCADE
-- revierte automáticamente este pago de deuda.
create table if not exists public.personal_debt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  personal_debt_id uuid not null references public.personal_debts(id) on delete cascade,
  payment_date date not null,
  paid_amount numeric(14, 2) not null check (paid_amount > 0),
  paid_currency text not null check (paid_currency in ('ARS', 'USD')),
  exchange_rate numeric(14, 4) check (exchange_rate is null or exchange_rate > 0),
  applied_amount numeric(14, 2) not null check (applied_amount > 0),
  surplus_amount numeric(14, 2) not null default 0 check (surplus_amount >= 0),
  transaction_id uuid references public.transactions(id) on delete cascade,
  surplus_transaction_id uuid references public.transactions(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists personal_debt_payments_user_debt_idx
  on public.personal_debt_payments (user_id, personal_debt_id, payment_date desc, created_at desc);

create index if not exists personal_debt_payments_debt_idx
  on public.personal_debt_payments (personal_debt_id);

create index if not exists personal_debt_payments_tx_idx
  on public.personal_debt_payments (transaction_id)
  where transaction_id is not null;

create index if not exists personal_debt_payments_surplus_tx_idx
  on public.personal_debt_payments (surplus_transaction_id)
  where surplus_transaction_id is not null;

alter table public.personal_debt_payments enable row level security;

drop policy if exists "Users can view their own personal debt payments" on public.personal_debt_payments;
create policy "Users can view their own personal debt payments"
  on public.personal_debt_payments for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own personal debt payments" on public.personal_debt_payments;
create policy "Users can insert their own personal debt payments"
  on public.personal_debt_payments for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.personal_debts d
      where d.id = personal_debt_id and d.user_id = (select auth.uid())
    )
    and (
      transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = transaction_id and t.user_id = (select auth.uid())
      )
    )
    and (
      surplus_transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = surplus_transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can update their own personal debt payments" on public.personal_debt_payments;
create policy "Users can update their own personal debt payments"
  on public.personal_debt_payments for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.personal_debts d
      where d.id = personal_debt_id and d.user_id = (select auth.uid())
    )
    and (
      transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = transaction_id and t.user_id = (select auth.uid())
      )
    )
    and (
      surplus_transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = surplus_transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can delete their own personal debt payments" on public.personal_debt_payments;
create policy "Users can delete their own personal debt payments"
  on public.personal_debt_payments for delete
  to authenticated
  using ((select auth.uid()) = user_id);

commit;
