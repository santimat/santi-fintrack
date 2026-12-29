-- Ingresos Programados (becas, sueldos y otros ingresos esperados)
-- y Cobros Pendientes resueltos (confirmados u omitidos) fuera del ledger.

begin;

-- ============================================================
-- 1. SCHEDULED_INCOMES (Ingresos Programados)
-- ============================================================
create table if not exists public.scheduled_incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  category text check (category is null or char_length(trim(category)) > 0),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  wallet_id uuid references public.wallets(id) on delete set null,
  reserve_id uuid references public.reserves(id) on delete set null,
  start_date date not null,
  frequency_unit text not null default 'month' check (frequency_unit in ('once', 'day', 'month')),
  frequency_interval smallint not null default 1 check (frequency_interval >= 1 and frequency_interval <= 365),
  total_occurrences smallint check (total_occurrences is null or (total_occurrences >= 1 and total_occurrences <= 240)),
  active boolean not null default true,
  reminder_enabled boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scheduled_incomes_frequency_check check (
    (frequency_unit = 'once' and frequency_interval = 1 and total_occurrences = 1)
    or (frequency_unit = 'day' and frequency_interval >= 1 and frequency_interval <= 365)
    or (frequency_unit = 'month' and frequency_interval >= 1 and frequency_interval <= 24)
  )
);

create index if not exists scheduled_incomes_user_active_idx
  on public.scheduled_incomes (user_id, active, start_date asc, created_at desc);

create index if not exists scheduled_incomes_wallet_idx
  on public.scheduled_incomes (wallet_id)
  where wallet_id is not null;

create index if not exists scheduled_incomes_reserve_idx
  on public.scheduled_incomes (reserve_id)
  where reserve_id is not null;

create index if not exists scheduled_incomes_reminders_idx
  on public.scheduled_incomes (start_date)
  where active = true and reminder_enabled = true;

alter table public.scheduled_incomes enable row level security;

drop policy if exists "Users can view their own scheduled incomes" on public.scheduled_incomes;
create policy "Users can view their own scheduled incomes"
  on public.scheduled_incomes for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own scheduled incomes" on public.scheduled_incomes;
create policy "Users can insert their own scheduled incomes"
  on public.scheduled_incomes for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      wallet_id is null
      or exists (select 1 from public.wallets w where w.id = wallet_id and w.user_id = (select auth.uid()))
    )
    and (
      reserve_id is null
      or exists (select 1 from public.reserves r where r.id = reserve_id and r.user_id = (select auth.uid()))
    )
  );

drop policy if exists "Users can update their own scheduled incomes" on public.scheduled_incomes;
create policy "Users can update their own scheduled incomes"
  on public.scheduled_incomes for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      wallet_id is null
      or exists (select 1 from public.wallets w where w.id = wallet_id and w.user_id = (select auth.uid()))
    )
    and (
      reserve_id is null
      or exists (select 1 from public.reserves r where r.id = reserve_id and r.user_id = (select auth.uid()))
    )
  );

drop policy if exists "Users can delete their own scheduled incomes" on public.scheduled_incomes;
create policy "Users can delete their own scheduled incomes"
  on public.scheduled_incomes for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 2. SCHEDULED_INCOME_OCCURRENCES (Cobros confirmados u omitidos)
-- ============================================================
-- Al eliminar la transacción de ingreso vinculada, ON DELETE CASCADE borra
-- la fila 'confirmed' y ese período vuelve automáticamente a quedar pendiente.
create table if not exists public.scheduled_income_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scheduled_income_id uuid not null references public.scheduled_incomes(id) on delete cascade,
  occurrence_index integer not null check (occurrence_index >= 1),
  expected_date date not null,
  status text not null check (status in ('confirmed', 'skipped')),
  transaction_id uuid references public.transactions(id) on delete cascade,
  resolved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint scheduled_income_occurrences_unique unique (scheduled_income_id, occurrence_index),
  constraint scheduled_income_occurrences_status_tx_check check (
    (status = 'confirmed' and transaction_id is not null)
    or (status = 'skipped' and transaction_id is null)
  )
);

create index if not exists scheduled_income_occurrences_user_income_idx
  on public.scheduled_income_occurrences (user_id, scheduled_income_id, occurrence_index asc);

create index if not exists scheduled_income_occurrences_tx_idx
  on public.scheduled_income_occurrences (transaction_id)
  where transaction_id is not null;

alter table public.scheduled_income_occurrences enable row level security;

drop policy if exists "Users can view their own scheduled income occurrences" on public.scheduled_income_occurrences;
create policy "Users can view their own scheduled income occurrences"
  on public.scheduled_income_occurrences for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own scheduled income occurrences" on public.scheduled_income_occurrences;
create policy "Users can insert their own scheduled income occurrences"
  on public.scheduled_income_occurrences for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.scheduled_incomes si
      where si.id = scheduled_income_id and si.user_id = (select auth.uid())
    )
    and (
      transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can update their own scheduled income occurrences" on public.scheduled_income_occurrences;
create policy "Users can update their own scheduled income occurrences"
  on public.scheduled_income_occurrences for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.scheduled_incomes si
      where si.id = scheduled_income_id and si.user_id = (select auth.uid())
    )
    and (
      transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can delete their own scheduled income occurrences" on public.scheduled_income_occurrences;
create policy "Users can delete their own scheduled income occurrences"
  on public.scheduled_income_occurrences for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 3. SCHEDULED_INCOME_REMINDER_LOGS (Auditoría de recordatorios push)
-- ============================================================
create table if not exists public.scheduled_income_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scheduled_income_id uuid not null references public.scheduled_incomes(id) on delete cascade,
  expected_date date not null,
  sent_at timestamptz not null default now(),
  constraint scheduled_income_reminder_logs_unique unique (scheduled_income_id, expected_date)
);

create index if not exists scheduled_income_reminder_logs_user_idx
  on public.scheduled_income_reminder_logs (user_id);

create index if not exists scheduled_income_reminder_logs_income_date_idx
  on public.scheduled_income_reminder_logs (scheduled_income_id, expected_date);

alter table public.scheduled_income_reminder_logs enable row level security;

drop policy if exists "Users can view their own scheduled income reminder logs" on public.scheduled_income_reminder_logs;
create policy "Users can view their own scheduled income reminder logs"
  on public.scheduled_income_reminder_logs for select
  to authenticated
  using ((select auth.uid()) = user_id);

commit;
