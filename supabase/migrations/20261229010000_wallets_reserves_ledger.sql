-- FinTrack v2: Wallets (Billeteras), Reserves (Reservas puras), Unified Ledger (Transacciones),
-- Subscriptions (Suscripciones independientes) & Installments (Compras en Cuotas)
-- Includes idempotent migration from legacy tables.

begin;

-- ============================================================
-- 1. WALLETS (Billeteras reales multimoneda ARS / USD)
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
  archived boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wallets_user_name_unique unique (user_id, name_key)
);

create index if not exists wallets_user_archived_idx
  on public.wallets (user_id, archived, created_at desc);

alter table public.wallets enable row level security;

drop policy if exists "Users can view their own wallets" on public.wallets;
create policy "Users can view their own wallets"
  on public.wallets for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own wallets" on public.wallets;
create policy "Users can insert their own wallets"
  on public.wallets for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own wallets" on public.wallets;
create policy "Users can update their own wallets"
  on public.wallets for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own wallets" on public.wallets;
create policy "Users can delete their own wallets"
  on public.wallets for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 2. RESERVES (Reservas puras multi-billetera en ARS y USD)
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
  on public.reserves for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own reserves" on public.reserves;
create policy "Users can insert their own reserves"
  on public.reserves for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      default_wallet_id is null
      or exists (
        select 1 from public.wallets w
        where w.id = default_wallet_id and w.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can update their own reserves" on public.reserves;
create policy "Users can update their own reserves"
  on public.reserves for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      default_wallet_id is null
      or exists (
        select 1 from public.wallets w
        where w.id = default_wallet_id and w.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can delete their own reserves" on public.reserves;
create policy "Users can delete their own reserves"
  on public.reserves for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 3. SUBSCRIPTIONS (Suscripciones independientes)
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

create index if not exists subscriptions_wallet_idx
  on public.subscriptions (wallet_id)
  where wallet_id is not null;

create index if not exists subscriptions_reserve_idx
  on public.subscriptions (reserve_id)
  where reserve_id is not null;

create index if not exists subscriptions_billing_reminders_idx
  on public.subscriptions (billing_day, billing_reminder_days_before)
  where active = true and is_trial = false and billing_reminder_enabled = true and billing_day is not null;

create index if not exists subscriptions_trial_reminders_idx
  on public.subscriptions (trial_ends_at, trial_reminder_days_before)
  where active = true and is_trial = true and trial_reminder_enabled = true and trial_ends_at is not null;

alter table public.subscriptions enable row level security;

drop policy if exists "Users can view their own subscriptions" on public.subscriptions;
create policy "Users can view their own subscriptions"
  on public.subscriptions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own subscriptions" on public.subscriptions;
create policy "Users can insert their own subscriptions"
  on public.subscriptions for insert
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

drop policy if exists "Users can update their own subscriptions" on public.subscriptions;
create policy "Users can update their own subscriptions"
  on public.subscriptions for update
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

drop policy if exists "Users can delete their own subscriptions" on public.subscriptions;
create policy "Users can delete their own subscriptions"
  on public.subscriptions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 4. TRANSACTIONS (Ledger unificado de doble partida)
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
  )
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, transaction_date desc, created_at desc);

create index if not exists transactions_user_type_date_idx
  on public.transactions (user_id, type, transaction_date desc);

create index if not exists transactions_from_wallet_idx
  on public.transactions (from_wallet_id)
  where from_wallet_id is not null;

create index if not exists transactions_to_wallet_idx
  on public.transactions (to_wallet_id)
  where to_wallet_id is not null;

create index if not exists transactions_from_reserve_idx
  on public.transactions (from_reserve_id)
  where from_reserve_id is not null;

create index if not exists transactions_to_reserve_idx
  on public.transactions (to_reserve_id)
  where to_reserve_id is not null;

create index if not exists transactions_subscription_idx
  on public.transactions (subscription_id)
  where subscription_id is not null;

alter table public.transactions enable row level security;

drop policy if exists "Users can view their own transactions" on public.transactions;
create policy "Users can view their own transactions"
  on public.transactions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own transactions" on public.transactions;
create policy "Users can insert their own transactions"
  on public.transactions for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      from_wallet_id is null
      or exists (select 1 from public.wallets w where w.id = from_wallet_id and w.user_id = (select auth.uid()))
    )
    and (
      to_wallet_id is null
      or exists (select 1 from public.wallets w where w.id = to_wallet_id and w.user_id = (select auth.uid()))
    )
    and (
      from_reserve_id is null
      or exists (select 1 from public.reserves r where r.id = from_reserve_id and r.user_id = (select auth.uid()))
    )
    and (
      to_reserve_id is null
      or exists (select 1 from public.reserves r where r.id = to_reserve_id and r.user_id = (select auth.uid()))
    )
    and (
      subscription_id is null
      or exists (select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = (select auth.uid()))
    )
  );

drop policy if exists "Users can update their own transactions" on public.transactions;
create policy "Users can update their own transactions"
  on public.transactions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      from_wallet_id is null
      or exists (select 1 from public.wallets w where w.id = from_wallet_id and w.user_id = (select auth.uid()))
    )
    and (
      to_wallet_id is null
      or exists (select 1 from public.wallets w where w.id = to_wallet_id and w.user_id = (select auth.uid()))
    )
    and (
      from_reserve_id is null
      or exists (select 1 from public.reserves r where r.id = from_reserve_id and r.user_id = (select auth.uid()))
    )
    and (
      to_reserve_id is null
      or exists (select 1 from public.reserves r where r.id = to_reserve_id and r.user_id = (select auth.uid()))
    )
    and (
      subscription_id is null
      or exists (select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = (select auth.uid()))
    )
  );

drop policy if exists "Users can delete their own transactions" on public.transactions;
create policy "Users can delete their own transactions"
  on public.transactions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 5. INSTALLMENTS (Compras en Cuotas / Deuda separada)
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

create index if not exists installments_wallet_idx
  on public.installments (wallet_id)
  where wallet_id is not null;

create index if not exists installments_reserve_idx
  on public.installments (reserve_id)
  where reserve_id is not null;

create index if not exists installments_reminders_idx
  on public.installments (due_day, reminder_days_before)
  where reminder_enabled = true and due_day is not null;

alter table public.installments enable row level security;

drop policy if exists "Users can view their own installments" on public.installments;
create policy "Users can view their own installments"
  on public.installments for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own installments" on public.installments;
create policy "Users can insert their own installments"
  on public.installments for insert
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

drop policy if exists "Users can update their own installments" on public.installments;
create policy "Users can update their own installments"
  on public.installments for update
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

drop policy if exists "Users can delete their own installments" on public.installments;
create policy "Users can delete their own installments"
  on public.installments for delete
  to authenticated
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
  on public.installment_payments (transaction_id)
  where transaction_id is not null;

alter table public.installment_payments enable row level security;

drop policy if exists "Users can view their own installment payments v2" on public.installment_payments;
create policy "Users can view their own installment payments v2"
  on public.installment_payments for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own installment payments v2" on public.installment_payments;
create policy "Users can insert their own installment payments v2"
  on public.installment_payments for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.installments i
      where i.id = installment_id and i.user_id = (select auth.uid())
    )
    and (
      transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can update their own installment payments v2" on public.installment_payments;
create policy "Users can update their own installment payments v2"
  on public.installment_payments for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.installments i
      where i.id = installment_id and i.user_id = (select auth.uid())
    )
    and (
      transaction_id is null
      or exists (
        select 1 from public.transactions t
        where t.id = transaction_id and t.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can delete their own installment payments v2" on public.installment_payments;
create policy "Users can delete their own installment payments v2"
  on public.installment_payments for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 6. MIGRACIÓN IDEMPOTENTE DE DATOS LEGACY -> v2
-- ============================================================
do $$
declare
  v_has_legacy boolean;
  r_user record;
  r_ib record;
  r_bud record;
  r_sub record;
  r_inc record;
  r_exp record;
  r_mov record;
  r_inst record;
  r_pay record;
  v_norm text;
  v_wallet_name text;
  v_wallet_kind text;
  v_wallet_id uuid;
  v_from_wallet_id uuid;
  v_to_wallet_id uuid;
  v_default_wallet_id uuid;
  v_usd_wallet_id uuid;
  v_reserve_exists boolean;
  v_sub_exists boolean;
  v_tx_exists boolean;
  v_is_dollar_method boolean;
  v_eff_currency text;
begin
  select exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'initial_balances'
  ) into v_has_legacy;

  if not v_has_legacy then
    return;
  end if;

  -- Skip data migration if wallets already populated (idempotent guard)
  if exists (select 1 from public.wallets limit 1) then
    return;
  end if;

  -- 6.1 Crear Wallets para cada usuario a partir de todos los medios usados
  for r_user in (
    select distinct user_id from (
      select user_id from public.initial_balances
      union select user_id from public.incomes
      union select user_id from public.expenses
      union select user_id from public.budgets
      union select user_id from public.budget_movements
      union select user_id from public.budget_subscriptions
      union select user_id from public.budget_installments
    ) u
  ) loop
    -- Insertar billeteras normalizadas para este usuario
    for r_ib in (
      select distinct raw_method from (
        select payment_method as raw_method from public.initial_balances where user_id = r_user.user_id
        union select payment_method from public.incomes where user_id = r_user.user_id
        union select payment_method from public.expenses where user_id = r_user.user_id
        union select payment_method from public.budgets where user_id = r_user.user_id
        union select payment_method from public.budget_movements where user_id = r_user.user_id
        union select source_payment_method from public.budget_movements where user_id = r_user.user_id
        union select payment_method from public.budget_subscriptions where user_id = r_user.user_id
        union select payment_method from public.budget_installments where user_id = r_user.user_id
      ) m
      where raw_method is not null and char_length(trim(raw_method)) > 0
    ) loop
      v_norm := lower(trim(r_ib.raw_method));
      if v_norm in ('mercado pago', 'mercadopago', 'mp', 'reservas (mp)', 'mercado pago reservas', 'mercadopago reservas', 'reservas mp') then
        v_wallet_name := 'Mercado Pago';
        v_wallet_kind := 'wallet';
      elsif v_norm in ('efectivo', 'cash', 'dólares', 'dolares', 'usd') then
        v_wallet_name := 'Efectivo';
        v_wallet_kind := 'cash';
      elsif v_norm like '%banco%' or v_norm like '%transferencia%' or v_norm like '%galicia%' or v_norm like '%santander%' or v_norm like '%bbva%' or v_norm like '%macro%' or v_norm like '%brubank%' then
        v_wallet_name := trim(r_ib.raw_method);
        v_wallet_kind := 'bank';
      elsif v_norm like '%ual%' or v_norm like '%personal pay%' or v_norm like '%modo%' or v_norm like '%lemon%' or v_norm like '%naranja%' or v_norm like '%billetera%' then
        v_wallet_name := trim(r_ib.raw_method);
        v_wallet_kind := 'wallet';
      else
        v_wallet_name := trim(r_ib.raw_method);
        v_wallet_kind := 'other';
      end if;

      insert into public.wallets (user_id, name, kind)
      values (r_user.user_id, v_wallet_name, v_wallet_kind)
      on conflict (user_id, name_key) do nothing;
    end loop;

    -- Asegurar al menos una billetera si el usuario tenía datos sin medio de pago
    if not exists (select 1 from public.wallets where user_id = r_user.user_id) then
      insert into public.wallets (user_id, name, kind)
      values (r_user.user_id, 'Efectivo', 'cash')
      on conflict (user_id, name_key) do nothing;
    end if;

    -- 6.2 Cargar saldos iniciales en wallets (consolidando Reservas (MP) -> Mercado Pago y Dólares -> Efectivo USD)
    for r_ib in (
      select payment_method, amount, currency, note
      from public.initial_balances
      where user_id = r_user.user_id
    ) loop
      v_norm := lower(trim(r_ib.payment_method));
      v_is_dollar_method := v_norm in ('dólares', 'dolares', 'usd');

      if v_norm in ('mercado pago', 'mercadopago', 'mp', 'reservas (mp)', 'mercado pago reservas', 'mercadopago reservas', 'reservas mp') then
        v_wallet_name := 'Mercado Pago';
      elsif v_norm in ('efectivo', 'cash', 'dólares', 'dolares', 'usd') then
        v_wallet_name := 'Efectivo';
      else
        v_wallet_name := trim(r_ib.payment_method);
      end if;

      v_eff_currency := case when v_is_dollar_method then 'USD' else r_ib.currency end;

      if v_eff_currency = 'USD' then
        update public.wallets
        set initial_balance_usd = initial_balance_usd + r_ib.amount,
            updated_at = now()
        where user_id = r_user.user_id and name_key = lower(trim(v_wallet_name));
      else
        update public.wallets
        set initial_balance_ars = initial_balance_ars + r_ib.amount,
            updated_at = now()
        where user_id = r_user.user_id and name_key = lower(trim(v_wallet_name));
      end if;
    end loop;

    -- Billetera por defecto del usuario (preferir Mercado Pago, luego Efectivo, luego la primera)
    select id into v_default_wallet_id
    from public.wallets
    where user_id = r_user.user_id
    order by case name_key when 'mercado pago' then 1 when 'efectivo' then 2 else 3 end, created_at asc
    limit 1;

    -- Billetera preferida para USD (preferir la que tiene initial_balance_usd > 0, luego Efectivo, luego default)
    select id into v_usd_wallet_id
    from public.wallets
    where user_id = r_user.user_id
    order by case when initial_balance_usd > 0 then 0 else 1 end,
             case name_key when 'efectivo' then 1 when 'mercado pago' then 2 else 3 end,
             created_at asc
    limit 1;

    -- 6.3 Migrar budgets -> reserves (todos los savings + subscriptions que tengan movimientos)
    for r_bud in (
      select b.*
      from public.budgets b
      where b.user_id = r_user.user_id
        and (
          b.kind = 'savings'
          or (
            b.kind = 'subscriptions'
            and exists (select 1 from public.budget_movements bm where bm.budget_id = b.id)
          )
        )
    ) loop
      v_wallet_id := null;
      if r_bud.payment_method is not null and char_length(trim(r_bud.payment_method)) > 0 then
        v_norm := lower(trim(r_bud.payment_method));
        v_wallet_name := case
          when v_norm in ('mercado pago', 'mercadopago', 'mp', 'reservas (mp)', 'mercado pago reservas', 'mercadopago reservas', 'reservas mp') then 'Mercado Pago'
          when v_norm in ('efectivo', 'cash', 'dólares', 'dolares', 'usd') then 'Efectivo'
          else trim(r_bud.payment_method)
        end;
        select id into v_wallet_id from public.wallets where user_id = r_user.user_id and name_key = lower(v_wallet_name);
      end if;

      insert into public.reserves (
        id, user_id, name, color, monthly_amount, monthly_currency,
        goal_amount, goal_currency, spending_limit, spending_limit_period,
        spending_limit_alert_pct, default_wallet_id, note, created_at
      ) values (
        r_bud.id, r_bud.user_id, r_bud.name, r_bud.color, r_bud.monthly_amount, r_bud.monthly_currency,
        r_bud.goal_amount, r_bud.goal_currency, r_bud.spending_limit, r_bud.spending_limit_period,
        r_bud.spending_limit_alert_pct, v_wallet_id, r_bud.note, r_bud.created_at
      )
      on conflict (id) do nothing;
    end loop;

    -- 6.4 Migrar budget_subscriptions -> subscriptions
    for r_sub in (
      select * from public.budget_subscriptions where user_id = r_user.user_id
    ) loop
      v_wallet_id := null;
      if r_sub.payment_method is not null and char_length(trim(r_sub.payment_method)) > 0 then
        v_norm := lower(trim(r_sub.payment_method));
        v_wallet_name := case
          when v_norm in ('mercado pago', 'mercadopago', 'mp', 'reservas (mp)', 'mercado pago reservas', 'mercadopago reservas', 'reservas mp') then 'Mercado Pago'
          when v_norm in ('efectivo', 'cash', 'dólares', 'dolares', 'usd') then 'Efectivo'
          else trim(r_sub.payment_method)
        end;
        select id into v_wallet_id from public.wallets where user_id = r_user.user_id and name_key = lower(v_wallet_name);
      end if;

      select exists (select 1 from public.reserves where id = r_sub.budget_id) into v_reserve_exists;

      insert into public.subscriptions (
        id, user_id, name, amount, currency, billing_day,
        billing_reminder_enabled, billing_reminder_days_before,
        wallet_id, reserve_id, active, is_trial, trial_started_at,
        trial_ends_at, trial_reminder_enabled, trial_reminder_days_before,
        note, created_at
      ) values (
        r_sub.id, r_sub.user_id, r_sub.name, r_sub.amount, r_sub.currency, r_sub.billing_day,
        r_sub.billing_reminder_enabled, r_sub.billing_reminder_days_before,
        v_wallet_id, case when v_reserve_exists then r_sub.budget_id else null end,
        r_sub.active, r_sub.is_trial, r_sub.trial_started_at,
        r_sub.trial_ends_at, r_sub.trial_reminder_enabled, r_sub.trial_reminder_days_before,
        r_sub.note, r_sub.created_at
      )
      on conflict (id) do nothing;
    end loop;

    -- 6.5 Migrar incomes -> transactions (income)
    for r_inc in (
      select * from public.incomes where user_id = r_user.user_id
    ) loop
      v_to_wallet_id := v_default_wallet_id;
      if r_inc.payment_method is not null and char_length(trim(r_inc.payment_method)) > 0 then
        v_norm := lower(trim(r_inc.payment_method));
        v_wallet_name := case
          when v_norm in ('mercado pago', 'mercadopago', 'mp', 'reservas (mp)', 'mercado pago reservas', 'mercadopago reservas', 'reservas mp') then 'Mercado Pago'
          when v_norm in ('efectivo', 'cash', 'dólares', 'dolares', 'usd') then 'Efectivo'
          else trim(r_inc.payment_method)
        end;
        select coalesce(
          (select id from public.wallets where user_id = r_user.user_id and name_key = lower(v_wallet_name)),
          v_default_wallet_id
        ) into v_to_wallet_id;
      end if;

      insert into public.transactions (
        id, user_id, type, name, category, currency, amount,
        to_wallet_id, transaction_date, note, created_at
      ) values (
        r_inc.id, r_inc.user_id, 'income', r_inc.name, r_inc.tag, 'ARS', r_inc.amount,
        v_to_wallet_id, r_inc.income_date, r_inc.note, r_inc.created_at
      )
      on conflict (id) do nothing;
    end loop;

    -- 6.6 Migrar expenses -> transactions (expense)
    for r_exp in (
      select * from public.expenses where user_id = r_user.user_id
    ) loop
      v_from_wallet_id := v_default_wallet_id;
      if r_exp.payment_method is not null and char_length(trim(r_exp.payment_method)) > 0 then
        v_norm := lower(trim(r_exp.payment_method));
        v_wallet_name := case
          when v_norm in ('mercado pago', 'mercadopago', 'mp', 'reservas (mp)', 'mercado pago reservas', 'mercadopago reservas', 'reservas mp') then 'Mercado Pago'
          when v_norm in ('efectivo', 'cash', 'dólares', 'dolares', 'usd') then 'Efectivo'
          else trim(r_exp.payment_method)
        end;
        select coalesce(
          (select id from public.wallets where user_id = r_user.user_id and name_key = lower(v_wallet_name)),
          v_default_wallet_id
        ) into v_from_wallet_id;
      end if;

      select exists (select 1 from public.reserves where id = r_exp.budget_id) into v_reserve_exists;
      select exists (select 1 from public.subscriptions where id = r_exp.subscription_id) into v_sub_exists;

      insert into public.transactions (
        id, user_id, type, name, category, currency, amount,
        from_wallet_id, from_reserve_id, reserve_amount,
        subscription_id, transaction_date, note, created_at
      ) values (
        r_exp.id, r_exp.user_id, 'expense', r_exp.name, r_exp.category, 'ARS', r_exp.amount,
        v_from_wallet_id,
        case when v_reserve_exists then r_exp.budget_id else null end,
        case when v_reserve_exists then r_exp.amount else null end,
        case when v_sub_exists then r_exp.subscription_id else null end,
        r_exp.expense_date, r_exp.note, r_exp.created_at
      )
      on conflict (id) do nothing;
    end loop;

    -- 6.7 Migrar budget_movements -> transactions (transfer / exchange)
    for r_mov in (
      select * from public.budget_movements where user_id = r_user.user_id
      order by movement_date asc, created_at asc
    ) loop
      select exists (select 1 from public.reserves where id = r_mov.budget_id) into v_reserve_exists;
      if not v_reserve_exists then
        continue;
      end if;

      -- Resolver billetera destino
      v_to_wallet_id := null;
      if r_mov.payment_method is not null and char_length(trim(r_mov.payment_method)) > 0 then
        v_norm := lower(trim(r_mov.payment_method));
        v_wallet_name := case
          when v_norm in ('mercado pago', 'mercadopago', 'mp', 'reservas (mp)', 'mercado pago reservas', 'mercadopago reservas', 'reservas mp') then 'Mercado Pago'
          when v_norm in ('efectivo', 'cash', 'dólares', 'dolares', 'usd') then 'Efectivo'
          else trim(r_mov.payment_method)
        end;
        select id into v_to_wallet_id from public.wallets where user_id = r_user.user_id and name_key = lower(v_wallet_name);
      end if;

      -- Resolver billetera origen
      v_from_wallet_id := null;
      if r_mov.source_payment_method is not null and char_length(trim(r_mov.source_payment_method)) > 0 then
        v_norm := lower(trim(r_mov.source_payment_method));
        v_wallet_name := case
          when v_norm in ('mercado pago', 'mercadopago', 'mp', 'reservas (mp)', 'mercado pago reservas', 'mercadopago reservas', 'reservas mp') then 'Mercado Pago'
          when v_norm in ('efectivo', 'cash', 'dólares', 'dolares', 'usd') then 'Efectivo'
          else trim(r_mov.source_payment_method)
        end;
        select id into v_from_wallet_id from public.wallets where user_id = r_user.user_id and name_key = lower(v_wallet_name);
      end if;

      if r_mov.type = 'add_ars' and r_mov.amount_ars > 0 then
        v_to_wallet_id := coalesce(v_to_wallet_id, v_from_wallet_id, v_default_wallet_id);
        v_from_wallet_id := coalesce(v_from_wallet_id, v_to_wallet_id, v_default_wallet_id);

        insert into public.transactions (
          id, user_id, type, name, currency, amount,
          from_wallet_id, from_reserve_id, to_wallet_id, to_reserve_id,
          transaction_date, note, created_at
        ) values (
          r_mov.id, r_mov.user_id, 'transfer',
          coalesce(nullif(trim(r_mov.note), ''), 'Reserva'),
          'ARS', r_mov.amount_ars,
          v_from_wallet_id, null, v_to_wallet_id, r_mov.budget_id,
          r_mov.movement_date, r_mov.note, r_mov.created_at
        )
        on conflict (id) do nothing;

      elsif r_mov.type = 'withdraw_ars' and r_mov.amount_ars > 0 then
        v_from_wallet_id := coalesce(v_to_wallet_id, v_from_wallet_id, v_default_wallet_id);
        v_to_wallet_id := v_from_wallet_id;

        insert into public.transactions (
          id, user_id, type, name, currency, amount,
          from_wallet_id, from_reserve_id, to_wallet_id, to_reserve_id,
          transaction_date, note, created_at
        ) values (
          r_mov.id, r_mov.user_id, 'transfer',
          coalesce(nullif(trim(r_mov.note), ''), 'Liberación de reserva'),
          'ARS', r_mov.amount_ars,
          v_from_wallet_id, r_mov.budget_id, v_to_wallet_id, null,
          r_mov.movement_date, r_mov.note, r_mov.created_at
        )
        on conflict (id) do nothing;

      elsif r_mov.type = 'buy_usd' and r_mov.amount_usd > 0 then
        if r_mov.amount_ars > 0 then
          v_from_wallet_id := coalesce(v_from_wallet_id, v_to_wallet_id, v_default_wallet_id);
          v_to_wallet_id := coalesce(v_to_wallet_id, v_usd_wallet_id, v_default_wallet_id);

          insert into public.transactions (
            id, user_id, type, name, currency, amount,
            to_currency, to_amount, exchange_rate,
            from_wallet_id, from_reserve_id, to_wallet_id, to_reserve_id,
            transaction_date, note, created_at
          ) values (
            r_mov.id, r_mov.user_id, 'exchange',
            coalesce(nullif(trim(r_mov.note), ''), 'Compra de USD'),
            'ARS', r_mov.amount_ars,
            'USD', r_mov.amount_usd, r_mov.usd_rate,
            v_from_wallet_id, r_mov.budget_id, v_to_wallet_id, r_mov.budget_id,
            r_mov.movement_date, r_mov.note, r_mov.created_at
          )
          on conflict (id) do nothing;
        else
          -- Dólares que ya existían en la billetera USD (ej. Efectivo USD) apartados a esta reserva
          v_to_wallet_id := coalesce(v_to_wallet_id, v_usd_wallet_id, v_default_wallet_id);
          v_from_wallet_id := v_to_wallet_id;

          insert into public.transactions (
            id, user_id, type, name, currency, amount, exchange_rate,
            from_wallet_id, from_reserve_id, to_wallet_id, to_reserve_id,
            transaction_date, note, created_at
          ) values (
            r_mov.id, r_mov.user_id, 'transfer',
            coalesce(nullif(trim(r_mov.note), ''), 'Reserva en USD'),
            'USD', r_mov.amount_usd, r_mov.usd_rate,
            v_from_wallet_id, null, v_to_wallet_id, r_mov.budget_id,
            r_mov.movement_date, r_mov.note, r_mov.created_at
          )
          on conflict (id) do nothing;
        end if;

      elsif r_mov.type = 'withdraw_usd' and r_mov.amount_usd > 0 then
        v_from_wallet_id := coalesce(v_to_wallet_id, v_usd_wallet_id, v_default_wallet_id);
        v_to_wallet_id := v_from_wallet_id;

        insert into public.transactions (
          id, user_id, type, name, currency, amount,
          from_wallet_id, from_reserve_id, to_wallet_id, to_reserve_id,
          transaction_date, note, created_at
        ) values (
          r_mov.id, r_mov.user_id, 'transfer',
          coalesce(nullif(trim(r_mov.note), ''), 'Liberación USD'),
          'USD', r_mov.amount_usd,
          v_from_wallet_id, r_mov.budget_id, v_to_wallet_id, null,
          r_mov.movement_date, r_mov.note, r_mov.created_at
        )
        on conflict (id) do nothing;
      end if;
    end loop;

    -- 6.8 Migrar budget_installments -> installments
    for r_inst in (
      select * from public.budget_installments where user_id = r_user.user_id
    ) loop
      v_wallet_id := null;
      if r_inst.payment_method is not null and char_length(trim(r_inst.payment_method)) > 0 then
        v_norm := lower(trim(r_inst.payment_method));
        v_wallet_name := case
          when v_norm in ('mercado pago', 'mercadopago', 'mp', 'reservas (mp)', 'mercado pago reservas', 'mercadopago reservas', 'reservas mp') then 'Mercado Pago'
          when v_norm in ('efectivo', 'cash', 'dólares', 'dolares', 'usd') then 'Efectivo'
          else trim(r_inst.payment_method)
        end;
        select id into v_wallet_id from public.wallets where user_id = r_user.user_id and name_key = lower(v_wallet_name);
      end if;

      insert into public.installments (
        id, user_id, name, installments_count, installment_amount, currency,
        due_day, reminder_enabled, reminder_days_before,
        provider, wallet_id, note, created_at
      ) values (
        r_inst.id, r_inst.user_id, r_inst.name, r_inst.installments_count, r_inst.installment_amount, r_inst.currency,
        r_inst.due_day, r_inst.reminder_enabled, r_inst.reminder_days_before,
        case
          when lower(coalesce(r_inst.note, '')) like '%mercado cr%' or lower(coalesce(r_inst.note, '')) like '%mercado credito%' then 'Mercado Crédito'
          else null
        end,
        v_wallet_id, r_inst.note, r_inst.created_at
      )
      on conflict (id) do nothing;
    end loop;

    -- 6.9 Migrar budget_installment_payments -> installment_payments
    for r_pay in (
      select * from public.budget_installment_payments where user_id = r_user.user_id
    ) loop
      select exists (select 1 from public.transactions where id = r_pay.expense_id) into v_tx_exists;

      insert into public.installment_payments (
        id, user_id, installment_id, installment_number, paid_at, transaction_id, created_at
      ) values (
        r_pay.id, r_pay.user_id, r_pay.installment_id, r_pay.installment_number, r_pay.paid_at,
        case when v_tx_exists then r_pay.expense_id else null end,
        r_pay.created_at
      )
      on conflict (installment_id, installment_number) do nothing;
    end loop;
  end loop;
end $$;

-- ============================================================
-- 7. REAPUNTAR FKs DE LOGS DE RECORDATORIOS A NUEVAS TABLAS
-- ============================================================
do $$
begin
  if exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public' and table_name = 'installment_reminder_logs'
      and constraint_name = 'installment_reminder_logs_installment_id_fkey'
  ) then
    alter table public.installment_reminder_logs
      drop constraint installment_reminder_logs_installment_id_fkey;
    alter table public.installment_reminder_logs
      add constraint installment_reminder_logs_installment_id_fkey
      foreign key (installment_id) references public.installments(id) on delete cascade;
  end if;

  if exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public' and table_name = 'subscription_trial_reminder_logs'
      and constraint_name = 'subscription_trial_reminder_logs_subscription_id_fkey'
  ) then
    alter table public.subscription_trial_reminder_logs
      drop constraint subscription_trial_reminder_logs_subscription_id_fkey;
    alter table public.subscription_trial_reminder_logs
      add constraint subscription_trial_reminder_logs_subscription_id_fkey
      foreign key (subscription_id) references public.subscriptions(id) on delete cascade;
  end if;

  if exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public' and table_name = 'subscription_billing_reminder_logs'
      and constraint_name = 'subscription_billing_reminder_logs_subscription_id_fkey'
  ) then
    alter table public.subscription_billing_reminder_logs
      drop constraint subscription_billing_reminder_logs_subscription_id_fkey;
    alter table public.subscription_billing_reminder_logs
      add constraint subscription_billing_reminder_logs_subscription_id_fkey
      foreign key (subscription_id) references public.subscriptions(id) on delete cascade;
  end if;
end $$;

commit;
