-- FinTrack v2: Esquema de Base de Datos con Row Level Security (RLS)
-- Modelo unificado: Billeteras multimoneda (ARS/USD), Reservas puras multi-billetera,
-- Ledger de Transacciones, Suscripciones independientes y Compras en Cuotas.

-- ============================================================
-- 1. BILLETERAS (Wallets multimoneda ARS / USD)
-- ============================================================
create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  name_key text generated always as (lower(trim(name))) stored,
  kind text not null default 'wallet' check (kind in ('wallet', 'bank', 'cash', 'other')),
  color text not null default '#2E2A28',
  initial_balance_ars numeric(14, 2) not null default 0 check (initial_balance_ars >= 0),
  initial_balance_usd numeric(14, 2) not null default 0 check (initial_balance_usd >= 0),
  yield_mode text not null default 'none' check (yield_mode in ('none', 'synced', 'manual')),
  yield_provider text check (yield_provider is null or char_length(trim(yield_provider)) > 0),
  yield_tna numeric(6, 2) check (yield_tna is null or (yield_tna > 0 and yield_tna <= 1000)),
  yield_started_at date,
  yield_credit_reserves boolean not null default false,
  archived boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wallets_user_name_unique unique (user_id, name_key),
  constraint wallets_yield_config_check check (
    (yield_mode = 'none' and yield_provider is null and yield_tna is null)
    or (yield_mode = 'synced' and yield_provider is not null)
    or (yield_mode = 'manual' and yield_tna is not null and yield_tna > 0)
  )
);

create index if not exists wallets_user_archived_idx
  on public.wallets (user_id, archived, created_at desc);

alter table public.wallets enable row level security;

drop policy if exists "Users can view their own wallets" on public.wallets;
create policy "Users can view their own wallets"
  on public.wallets for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own wallets" on public.wallets;
create policy "Users can insert their own wallets"
  on public.wallets for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own wallets" on public.wallets;
create policy "Users can update their own wallets"
  on public.wallets for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own wallets" on public.wallets;
create policy "Users can delete their own wallets"
  on public.wallets for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 2. RESERVAS (Bolsillos de dinero real multi-billetera)
-- ============================================================
create table if not exists public.reserves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  color text not null default '#234E6B',
  monthly_amount numeric(14, 2) check (monthly_amount is null or monthly_amount > 0),
  monthly_currency text not null default 'ARS' check (monthly_currency in ('ARS', 'USD')),
  goal_amount numeric(14, 2) check (goal_amount is null or goal_amount > 0),
  goal_currency text not null default 'ARS' check (goal_currency in ('ARS', 'USD')),
  spending_limit numeric(14, 2) check (spending_limit is null or spending_limit > 0),
  spending_limit_period text not null default 'monthly' check (spending_limit_period in ('monthly', 'total')),
  spending_limit_alert_pct smallint not null default 80 check (spending_limit_alert_pct >= 50 and spending_limit_alert_pct <= 99),
  default_wallet_id uuid references public.wallets(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists reserves_user_created_idx
  on public.reserves (user_id, created_at desc);

create index if not exists reserves_default_wallet_idx
  on public.reserves (default_wallet_id)
  where default_wallet_id is not null;

alter table public.reserves enable row level security;

drop policy if exists "Users can view their own reserves" on public.reserves;
create policy "Users can view their own reserves"
  on public.reserves for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own reserves" on public.reserves;
create policy "Users can insert their own reserves"
  on public.reserves for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      default_wallet_id is null
      or exists (select 1 from public.wallets w where w.id = default_wallet_id and w.user_id = (select auth.uid()))
    )
  );

drop policy if exists "Users can update their own reserves" on public.reserves;
create policy "Users can update their own reserves"
  on public.reserves for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      default_wallet_id is null
      or exists (select 1 from public.wallets w where w.id = default_wallet_id and w.user_id = (select auth.uid()))
    )
  );

drop policy if exists "Users can delete their own reserves" on public.reserves;
create policy "Users can delete their own reserves"
  on public.reserves for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 3. SUSCRIPCIONES (Independientes de Reservas)
-- ============================================================
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  billing_day smallint check (billing_day is null or (billing_day >= 1 and billing_day <= 31)),
  billing_reminder_enabled boolean not null default false,
  billing_reminder_days_before smallint not null default 3 check (billing_reminder_days_before >= 0 and billing_reminder_days_before <= 30),
  wallet_id uuid references public.wallets(id) on delete set null,
  reserve_id uuid references public.reserves(id) on delete set null,
  active boolean not null default true,
  is_trial boolean not null default false,
  trial_started_at date,
  trial_ends_at date,
  trial_reminder_enabled boolean not null default false,
  trial_reminder_days_before smallint not null default 3 check (trial_reminder_days_before >= 0 and trial_reminder_days_before <= 30),
  note text,
  service_key text,
  icon text,
  created_at timestamptz not null default now(),
  constraint subscriptions_billing_reminder_check check (
    (not billing_reminder_enabled) or (billing_day is not null)
  ),
  constraint subscriptions_trial_ends_at_check check (
    (not is_trial) or (trial_ends_at is not null)
  ),
  constraint subscriptions_trial_dates_check check (
    (trial_started_at is null) or (trial_ends_at is null) or (trial_ends_at >= trial_started_at)
  ),
  constraint subscriptions_trial_reminder_check check (
    (not trial_reminder_enabled) or (is_trial and trial_ends_at is not null)
  )
);

create index if not exists subscriptions_user_billing_idx
  on public.subscriptions (user_id, billing_day asc nulls last, created_at desc);

create index if not exists subscriptions_billing_reminders_idx
  on public.subscriptions (billing_day, billing_reminder_days_before)
  where active = true and is_trial = false and billing_reminder_enabled = true and billing_day is not null;

create index if not exists subscriptions_trial_reminders_idx
  on public.subscriptions (trial_ends_at, trial_reminder_days_before)
  where active = true and is_trial = true and trial_reminder_enabled = true and trial_ends_at is not null;

alter table public.subscriptions enable row level security;

drop policy if exists "Users can view their own subscriptions" on public.subscriptions;
create policy "Users can view their own subscriptions"
  on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own subscriptions" on public.subscriptions;
create policy "Users can insert their own subscriptions"
  on public.subscriptions for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (wallet_id is null or exists (select 1 from public.wallets w where w.id = wallet_id and w.user_id = (select auth.uid())))
    and (reserve_id is null or exists (select 1 from public.reserves r where r.id = reserve_id and r.user_id = (select auth.uid())))
  );

drop policy if exists "Users can update their own subscriptions" on public.subscriptions;
create policy "Users can update their own subscriptions"
  on public.subscriptions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (wallet_id is null or exists (select 1 from public.wallets w where w.id = wallet_id and w.user_id = (select auth.uid())))
    and (reserve_id is null or exists (select 1 from public.reserves r where r.id = reserve_id and r.user_id = (select auth.uid())))
  );

drop policy if exists "Users can delete their own subscriptions" on public.subscriptions;
create policy "Users can delete their own subscriptions"
  on public.subscriptions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 4. TRANSACCIONES (Ledger unificado)
-- ============================================================
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income', 'expense', 'transfer', 'exchange', 'adjustment')),
  name text check (name is null or char_length(trim(name)) > 0),
  category text check (category is null or char_length(trim(category)) > 0),
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  amount numeric(14, 2) not null check (amount > 0),
  to_currency text check (to_currency is null or to_currency in ('ARS', 'USD')),
  to_amount numeric(14, 2) check (to_amount is null or to_amount > 0),
  exchange_rate numeric(14, 4) check (exchange_rate is null or exchange_rate > 0),
  from_wallet_id uuid references public.wallets(id) on delete restrict,
  from_reserve_id uuid references public.reserves(id) on delete set null,
  reserve_amount numeric(14, 2) check (reserve_amount is null or reserve_amount >= 0),
  to_wallet_id uuid references public.wallets(id) on delete restrict,
  to_reserve_id uuid references public.reserves(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  transaction_date date not null default current_date,
  transaction_time text,
  note text,
  created_at timestamptz not null default now(),
  constraint transactions_shape_check check (
    (type = 'income' and to_wallet_id is not null and from_wallet_id is null)
    or (type = 'expense' and from_wallet_id is not null and to_wallet_id is null)
    or (type = 'transfer' and from_wallet_id is not null and to_wallet_id is not null)
    or (
      type = 'exchange'
      and from_wallet_id is not null
      and to_wallet_id is not null
      and to_currency is not null
      and to_amount is not null
      and to_currency <> currency
    )
    or (
      type = 'adjustment'
      and (
        (from_wallet_id is not null and to_wallet_id is null)
        or (to_wallet_id is not null and from_wallet_id is null)
      )
    )
  ),
  constraint transactions_reserve_amount_lte_amount_check check (
    reserve_amount is null or reserve_amount <= amount
  ),
  constraint transactions_time_format_check check (
    transaction_time is null or transaction_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  )
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, transaction_date desc, created_at desc);

create index if not exists transactions_user_type_date_idx
  on public.transactions (user_id, type, transaction_date desc);

create index if not exists transactions_from_wallet_idx
  on public.transactions (from_wallet_id) where from_wallet_id is not null;

create index if not exists transactions_to_wallet_idx
  on public.transactions (to_wallet_id) where to_wallet_id is not null;

create index if not exists transactions_from_reserve_idx
  on public.transactions (from_reserve_id) where from_reserve_id is not null;

create index if not exists transactions_to_reserve_idx
  on public.transactions (to_reserve_id) where to_reserve_id is not null;

create index if not exists transactions_subscription_idx
  on public.transactions (subscription_id) where subscription_id is not null;

alter table public.transactions enable row level security;

drop policy if exists "Users can view their own transactions" on public.transactions;
create policy "Users can view their own transactions"
  on public.transactions for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own transactions" on public.transactions;
create policy "Users can insert their own transactions"
  on public.transactions for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (from_wallet_id is null or exists (select 1 from public.wallets w where w.id = from_wallet_id and w.user_id = (select auth.uid())))
    and (to_wallet_id is null or exists (select 1 from public.wallets w where w.id = to_wallet_id and w.user_id = (select auth.uid())))
    and (from_reserve_id is null or exists (select 1 from public.reserves r where r.id = from_reserve_id and r.user_id = (select auth.uid())))
    and (to_reserve_id is null or exists (select 1 from public.reserves r where r.id = to_reserve_id and r.user_id = (select auth.uid())))
    and (subscription_id is null or exists (select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = (select auth.uid())))
  );

drop policy if exists "Users can update their own transactions" on public.transactions;
create policy "Users can update their own transactions"
  on public.transactions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (from_wallet_id is null or exists (select 1 from public.wallets w where w.id = from_wallet_id and w.user_id = (select auth.uid())))
    and (to_wallet_id is null or exists (select 1 from public.wallets w where w.id = to_wallet_id and w.user_id = (select auth.uid())))
    and (from_reserve_id is null or exists (select 1 from public.reserves r where r.id = from_reserve_id and r.user_id = (select auth.uid())))
    and (to_reserve_id is null or exists (select 1 from public.reserves r where r.id = to_reserve_id and r.user_id = (select auth.uid())))
    and (subscription_id is null or exists (select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = (select auth.uid())))
  );

drop policy if exists "Users can delete their own transactions" on public.transactions;
create policy "Users can delete their own transactions"
  on public.transactions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 5. COMPRAS EN CUOTAS Y PAGOS (Deuda separada)
-- ============================================================
create table if not exists public.installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  installments_count smallint not null check (installments_count >= 1 and installments_count <= 120),
  installment_amount numeric(14, 2) not null check (installment_amount > 0),
  total_amount numeric(14, 2) generated always as (round((installments_count * installment_amount)::numeric, 2)) stored,
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  due_day smallint check (due_day is null or (due_day >= 1 and due_day <= 31)),
  reminder_enabled boolean not null default false,
  reminder_days_before smallint not null default 3 check (reminder_days_before >= 0 and reminder_days_before <= 30),
  provider text check (provider is null or char_length(trim(provider)) > 0),
  wallet_id uuid references public.wallets(id) on delete set null,
  reserve_id uuid references public.reserves(id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  constraint installments_reminder_due_day_check check (
    (not reminder_enabled) or (due_day is not null)
  )
);

create index if not exists installments_user_due_idx
  on public.installments (user_id, due_day asc nulls last, created_at desc);

create index if not exists installments_reminders_idx
  on public.installments (due_day, reminder_days_before)
  where reminder_enabled = true and due_day is not null;

alter table public.installments enable row level security;

drop policy if exists "Users can view their own installments" on public.installments;
create policy "Users can view their own installments"
  on public.installments for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own installments" on public.installments;
create policy "Users can insert their own installments"
  on public.installments for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (wallet_id is null or exists (select 1 from public.wallets w where w.id = wallet_id and w.user_id = (select auth.uid())))
    and (reserve_id is null or exists (select 1 from public.reserves r where r.id = reserve_id and r.user_id = (select auth.uid())))
  );

drop policy if exists "Users can update their own installments" on public.installments;
create policy "Users can update their own installments"
  on public.installments for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (wallet_id is null or exists (select 1 from public.wallets w where w.id = wallet_id and w.user_id = (select auth.uid())))
    and (reserve_id is null or exists (select 1 from public.reserves r where r.id = reserve_id and r.user_id = (select auth.uid())))
  );

drop policy if exists "Users can delete their own installments" on public.installments;
create policy "Users can delete their own installments"
  on public.installments for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.installment_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  installment_id uuid not null references public.installments(id) on delete cascade,
  installment_number smallint not null check (installment_number >= 1 and installment_number <= 120),
  paid_at date not null default current_date,
  transaction_id uuid references public.transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint installment_payments_unique unique (installment_id, installment_number)
);

create index if not exists installment_payments_user_inst_idx
  on public.installment_payments (user_id, installment_id, installment_number asc);

create index if not exists installment_payments_tx_idx
  on public.installment_payments (transaction_id) where transaction_id is not null;

alter table public.installment_payments enable row level security;

drop policy if exists "Users can view their own installment payments v2" on public.installment_payments;
create policy "Users can view their own installment payments v2"
  on public.installment_payments for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own installment payments v2" on public.installment_payments;
create policy "Users can insert their own installment payments v2"
  on public.installment_payments for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.installments i where i.id = installment_id and i.user_id = (select auth.uid()))
    and (transaction_id is null or exists (select 1 from public.transactions t where t.id = transaction_id and t.user_id = (select auth.uid())))
  );

drop policy if exists "Users can update their own installment payments v2" on public.installment_payments;
create policy "Users can update their own installment payments v2"
  on public.installment_payments for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.installments i where i.id = installment_id and i.user_id = (select auth.uid()))
    and (transaction_id is null or exists (select 1 from public.transactions t where t.id = transaction_id and t.user_id = (select auth.uid())))
  );

drop policy if exists "Users can delete their own installment payments v2" on public.installment_payments;
create policy "Users can delete their own installment payments v2"
  on public.installment_payments for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 6. CONFIGURACIÓN DE CUOTAS Y NOTIFICACIONES WEB PUSH
-- ============================================================
create table if not exists public.installment_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  monthly_limit numeric(14, 2) check (monthly_limit is null or monthly_limit > 0),
  alert_pct smallint not null default 80 check (alert_pct >= 50 and alert_pct <= 99),
  updated_at timestamptz not null default now()
);

alter table public.installment_settings enable row level security;

drop policy if exists "Users can view their own installment settings" on public.installment_settings;
create policy "Users can view their own installment settings"
  on public.installment_settings for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own installment settings" on public.installment_settings;
create policy "Users can insert their own installment settings"
  on public.installment_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own installment settings" on public.installment_settings;
create policy "Users can update their own installment settings"
  on public.installment_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own installment settings" on public.installment_settings;
create policy "Users can delete their own installment settings"
  on public.installment_settings for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_user_endpoint_unique unique (user_id, endpoint)
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

drop policy if exists "Users can view their own push subscriptions" on public.push_subscriptions;
create policy "Users can view their own push subscriptions"
  on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert their own push subscriptions" on public.push_subscriptions;
create policy "Users can insert their own push subscriptions"
  on public.push_subscriptions for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own push subscriptions" on public.push_subscriptions;
create policy "Users can update their own push subscriptions"
  on public.push_subscriptions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own push subscriptions" on public.push_subscriptions;
create policy "Users can delete their own push subscriptions"
  on public.push_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.installment_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  installment_id uuid not null references public.installments(id) on delete cascade,
  due_date date not null,
  sent_at timestamptz not null default now(),
  constraint installment_reminder_logs_unique unique (installment_id, due_date)
);

create index if not exists installment_reminder_logs_user_idx on public.installment_reminder_logs (user_id);
create index if not exists installment_reminder_logs_inst_due_idx on public.installment_reminder_logs (installment_id, due_date);
alter table public.installment_reminder_logs enable row level security;
drop policy if exists "Users can view their own installment reminder logs" on public.installment_reminder_logs;
create policy "Users can view their own installment reminder logs"
  on public.installment_reminder_logs for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.subscription_trial_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  trial_ends_at date not null,
  sent_at timestamptz not null default now(),
  constraint subscription_trial_reminder_logs_unique unique (subscription_id, trial_ends_at)
);

create index if not exists subscription_trial_reminder_logs_user_idx on public.subscription_trial_reminder_logs (user_id);
create index if not exists subscription_trial_reminder_logs_sub_end_idx on public.subscription_trial_reminder_logs (subscription_id, trial_ends_at);
alter table public.subscription_trial_reminder_logs enable row level security;
drop policy if exists "Users can view their own subscription trial reminder logs" on public.subscription_trial_reminder_logs;
create policy "Users can view their own subscription trial reminder logs"
  on public.subscription_trial_reminder_logs for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.subscription_billing_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  billing_date date not null,
  sent_at timestamptz not null default now(),
  constraint subscription_billing_reminder_logs_unique unique (subscription_id, billing_date)
);

create index if not exists subscription_billing_reminder_logs_user_idx on public.subscription_billing_reminder_logs (user_id);
create index if not exists subscription_billing_reminder_logs_sub_date_idx on public.subscription_billing_reminder_logs (subscription_id, billing_date);
alter table public.subscription_billing_reminder_logs enable row level security;
drop policy if exists "Users can view their own subscription billing reminder logs" on public.subscription_billing_reminder_logs;
create policy "Users can view their own subscription billing reminder logs"
  on public.subscription_billing_reminder_logs for select to authenticated using ((select auth.uid()) = user_id);


-- ============================================================
-- SCHEDULED_INCOMES (Ingresos Programados y Cobros Pendientes)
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

-- ============================================================
-- WALLET_YIELD_DAYS (Rendimientos Diarios Pendientes / Confirmados)
-- ============================================================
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

-- =============================================================================
-- Categorías personalizadas de transacciones (ícono + color de acento)
-- =============================================================================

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

-- =============================================================================
-- Feedback de usuarios y bandeja de administración
-- =============================================================================

create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text,
  user_name text,
  type text not null check (type in ('idea', 'improvement', 'bug')),
  message text not null check (char_length(trim(message)) >= 5 and char_length(message) <= 2000),
  page_path text not null default '/',
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_feedback_status_created_idx
  on public.user_feedback (status, created_at desc);

create index if not exists user_feedback_user_id_idx
  on public.user_feedback (user_id);

alter table public.user_feedback enable row level security;

drop policy if exists "Users can insert their own feedback" on public.user_feedback;
create policy "Users can insert their own feedback"
  on public.user_feedback for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can view their own feedback or admin can view all" on public.user_feedback;
create policy "Users can view their own feedback or admin can view all"
  on public.user_feedback for select to authenticated
  using (
    (select auth.uid()) = user_id
    or lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'tinomaturo14@gmail.com'
  );

drop policy if exists "Admin can update feedback" on public.user_feedback;
create policy "Admin can update feedback"
  on public.user_feedback for update to authenticated
  using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'tinomaturo14@gmail.com')
  with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'tinomaturo14@gmail.com');

drop policy if exists "Admin can delete feedback" on public.user_feedback;
create policy "Admin can delete feedback"
  on public.user_feedback for delete to authenticated
  using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'tinomaturo14@gmail.com');

-- =============================================================================
-- Registro de entrega única de push prompt de feedback por usuario
-- =============================================================================

create table if not exists public.feedback_prompt_deliveries (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sent_at timestamptz not null default now()
);

alter table public.feedback_prompt_deliveries enable row level security;

drop policy if exists "Users can view their own feedback prompt delivery" on public.feedback_prompt_deliveries;
create policy "Users can view their own feedback prompt delivery"
  on public.feedback_prompt_deliveries for select to authenticated
  using ((select auth.uid()) = user_id);
