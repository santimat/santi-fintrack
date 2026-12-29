-- FinTrack: Esquema de Base de Datos con Row Level Security (RLS)

-- ============================================================
-- 1. INGRESOS
-- ============================================================
create table if not exists public.incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text check (name is null or char_length(trim(name)) > 0),
  tag text check (tag is null or char_length(trim(tag)) > 0),
  amount numeric(14, 2) not null check (amount > 0),
  income_date date not null default current_date,
  payment_method text check (payment_method is null or char_length(trim(payment_method)) > 0),
  note text,
  created_at timestamptz not null default now(),
  constraint incomes_name_or_tag_check check (
    (name is not null and char_length(trim(name)) > 0)
    or (tag is not null and char_length(trim(tag)) > 0)
  )
);

create index if not exists incomes_user_date_idx
  on public.incomes (user_id, income_date desc, created_at desc);

alter table public.incomes enable row level security;

drop policy if exists "Users can view their own incomes" on public.incomes;
create policy "Users can view their own incomes"
  on public.incomes for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own incomes" on public.incomes;
create policy "Users can insert their own incomes"
  on public.incomes for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own incomes" on public.incomes;
create policy "Users can update their own incomes"
  on public.incomes for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own incomes" on public.incomes;
create policy "Users can delete their own incomes"
  on public.incomes for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 2. BUDGETS (Reservas / Fondos en ARS y USD)
-- ============================================================
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  color text not null default '#234E6B',
  kind text not null default 'savings' check (kind in ('savings', 'subscriptions', 'installments')),
  monthly_amount numeric(14, 2) check (monthly_amount is null or monthly_amount > 0),
  monthly_currency text not null default 'ARS' check (monthly_currency in ('ARS', 'USD')),
  goal_amount numeric(14, 2) check (goal_amount is null or goal_amount > 0),
  goal_currency text not null default 'ARS' check (goal_currency in ('ARS', 'USD')),
  spending_limit numeric(14, 2) check (spending_limit is null or spending_limit > 0),
  spending_limit_period text not null default 'monthly' check (spending_limit_period in ('monthly', 'total')),
  spending_limit_alert_pct smallint not null default 80 check (spending_limit_alert_pct >= 50 and spending_limit_alert_pct <= 99),
  payment_method text check (payment_method is null or char_length(trim(payment_method)) > 0),
  note text,
  created_at timestamptz not null default now()
);

create index if not exists budgets_user_created_idx
  on public.budgets (user_id, created_at desc);

-- Migración idempotente del constraint de tipo y medio de pago para bases existentes
alter table public.budgets drop constraint if exists budgets_kind_check;
alter table public.budgets
  add constraint budgets_kind_check
  check (kind in ('savings', 'subscriptions', 'installments'));

alter table public.budgets
  add column if not exists payment_method text;
alter table public.budgets drop constraint if exists budgets_payment_method_check;
alter table public.budgets
  add constraint budgets_payment_method_check
  check (payment_method is null or char_length(trim(payment_method)) > 0);

alter table public.budgets enable row level security;

drop policy if exists "Users can view their own budgets" on public.budgets;
create policy "Users can view their own budgets"
  on public.budgets for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own budgets" on public.budgets;
create policy "Users can insert their own budgets"
  on public.budgets for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own budgets" on public.budgets;
create policy "Users can update their own budgets"
  on public.budgets for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own budgets" on public.budgets;
create policy "Users can delete their own budgets"
  on public.budgets for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.budget_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  budget_id uuid not null references public.budgets(id) on delete cascade,
  type text not null check (type in ('add_ars', 'withdraw_ars', 'buy_usd', 'withdraw_usd')),
  amount_ars numeric(14, 2) not null default 0 check (amount_ars >= 0),
  amount_usd numeric(14, 2) not null default 0 check (amount_usd >= 0),
  usd_rate numeric(14, 2) check (usd_rate is null or usd_rate > 0),
  movement_date date not null default current_date,
  payment_method text check (payment_method is null or char_length(trim(payment_method)) > 0),
  source_payment_method text check (source_payment_method is null or char_length(trim(source_payment_method)) > 0),
  affects_balance boolean not null default true,
  note text,
  created_at timestamptz not null default now()
);

-- Migración idempotente: medio de origen e impacto en balance en movimientos de reservas
alter table public.budget_movements
  add column if not exists source_payment_method text;
alter table public.budget_movements drop constraint if exists budget_movements_source_payment_method_check;
alter table public.budget_movements
  add constraint budget_movements_source_payment_method_check
  check (source_payment_method is null or char_length(trim(source_payment_method)) > 0);
alter table public.budget_movements
  add column if not exists affects_balance boolean not null default true;

create index if not exists budget_movements_user_budget_date_idx
  on public.budget_movements (user_id, budget_id, movement_date desc, created_at desc);

create index if not exists budget_movements_budget_idx
  on public.budget_movements (budget_id);

alter table public.budget_movements enable row level security;

drop policy if exists "Users can view their own budget movements" on public.budget_movements;
create policy "Users can view their own budget movements"
  on public.budget_movements for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own budget movements" on public.budget_movements;
create policy "Users can insert their own budget movements"
  on public.budget_movements for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.budgets b
      where b.id = budget_id and b.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can update their own budget movements" on public.budget_movements;
create policy "Users can update their own budget movements"
  on public.budget_movements for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.budgets b
      where b.id = budget_id and b.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can delete their own budget movements" on public.budget_movements;
create policy "Users can delete their own budget movements"
  on public.budget_movements for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 2b. SUSCRIPCIONES POR BUDGET
-- ============================================================
create table if not exists public.budget_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  budget_id uuid not null references public.budgets(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  billing_day smallint check (billing_day is null or (billing_day >= 1 and billing_day <= 31)),
  billing_reminder_enabled boolean not null default false,
  billing_reminder_days_before smallint not null default 3 check (billing_reminder_days_before >= 0 and billing_reminder_days_before <= 30),
  payment_method text check (payment_method is null or char_length(trim(payment_method)) > 0),
  active boolean not null default true,
  is_trial boolean not null default false,
  trial_started_at date,
  trial_ends_at date,
  trial_reminder_enabled boolean not null default false,
  trial_reminder_days_before smallint not null default 3 check (trial_reminder_days_before >= 0 and trial_reminder_days_before <= 30),
  note text,
  created_at timestamptz not null default now(),
  constraint budget_subscriptions_billing_reminder_check check (
    (not billing_reminder_enabled) or (billing_day is not null)
  ),
  constraint budget_subscriptions_trial_ends_at_check check (
    (not is_trial) or (trial_ends_at is not null)
  ),
  constraint budget_subscriptions_trial_dates_check check (
    (trial_started_at is null) or (trial_ends_at is null) or (trial_ends_at >= trial_started_at)
  ),
  constraint budget_subscriptions_trial_reminder_check check (
    (not trial_reminder_enabled) or (is_trial and trial_ends_at is not null)
  )
);

-- Migración idempotente: columnas e índices para avisos de cobro y pruebas en suscripciones
alter table public.budget_subscriptions
  add column if not exists billing_reminder_enabled boolean not null default false;
alter table public.budget_subscriptions
  add column if not exists billing_reminder_days_before smallint not null default 3;
alter table public.budget_subscriptions drop constraint if exists budget_subscriptions_billing_days_check;
alter table public.budget_subscriptions
  add constraint budget_subscriptions_billing_days_check
  check (billing_reminder_days_before >= 0 and billing_reminder_days_before <= 30);
alter table public.budget_subscriptions drop constraint if exists budget_subscriptions_billing_reminder_check;
alter table public.budget_subscriptions
  add constraint budget_subscriptions_billing_reminder_check
  check ((not billing_reminder_enabled) or (billing_day is not null));

alter table public.budget_subscriptions
  add column if not exists is_trial boolean not null default false;
alter table public.budget_subscriptions
  add column if not exists trial_started_at date;
alter table public.budget_subscriptions
  add column if not exists trial_ends_at date;
alter table public.budget_subscriptions
  add column if not exists trial_reminder_enabled boolean not null default false;
alter table public.budget_subscriptions
  add column if not exists trial_reminder_days_before smallint not null default 3;

alter table public.budget_subscriptions drop constraint if exists budget_subscriptions_trial_days_check;
alter table public.budget_subscriptions
  add constraint budget_subscriptions_trial_days_check
  check (trial_reminder_days_before >= 0 and trial_reminder_days_before <= 30);

alter table public.budget_subscriptions drop constraint if exists budget_subscriptions_trial_ends_at_check;
alter table public.budget_subscriptions
  add constraint budget_subscriptions_trial_ends_at_check
  check ((not is_trial) or (trial_ends_at is not null));

alter table public.budget_subscriptions drop constraint if exists budget_subscriptions_trial_dates_check;
alter table public.budget_subscriptions
  add constraint budget_subscriptions_trial_dates_check
  check ((trial_started_at is null) or (trial_ends_at is null) or (trial_ends_at >= trial_started_at));

alter table public.budget_subscriptions drop constraint if exists budget_subscriptions_trial_reminder_check;
alter table public.budget_subscriptions
  add constraint budget_subscriptions_trial_reminder_check
  check ((not trial_reminder_enabled) or (is_trial and trial_ends_at is not null));

create index if not exists budget_subscriptions_user_budget_idx
  on public.budget_subscriptions (user_id, budget_id, billing_day asc nulls last, created_at desc);

create index if not exists budget_subscriptions_billing_reminders_idx
  on public.budget_subscriptions (billing_day, billing_reminder_days_before)
  where active = true and is_trial = false and billing_reminder_enabled = true and billing_day is not null;

create index if not exists budget_subscriptions_trial_reminders_idx
  on public.budget_subscriptions (trial_ends_at, trial_reminder_days_before)
  where active = true and is_trial = true and trial_reminder_enabled = true and trial_ends_at is not null;

alter table public.budget_subscriptions enable row level security;

drop policy if exists "Users can view their own budget subscriptions" on public.budget_subscriptions;
create policy "Users can view their own budget subscriptions"
  on public.budget_subscriptions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own budget subscriptions" on public.budget_subscriptions;
create policy "Users can insert their own budget subscriptions"
  on public.budget_subscriptions for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.budgets b
      where b.id = budget_id and b.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can update their own budget subscriptions" on public.budget_subscriptions;
create policy "Users can update their own budget subscriptions"
  on public.budget_subscriptions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.budgets b
      where b.id = budget_id and b.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can delete their own budget subscriptions" on public.budget_subscriptions;
create policy "Users can delete their own budget subscriptions"
  on public.budget_subscriptions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 3. GASTOS (vinculados opcionalmente a un Budget / Suscripción)
-- ============================================================
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text check (name is null or char_length(trim(name)) > 0),
  category text check (category is null or char_length(trim(category)) > 0),
  amount numeric(14, 2) not null check (amount > 0),
  expense_date date not null default current_date,
  budget_id uuid references public.budgets(id) on delete set null,
  subscription_id uuid references public.budget_subscriptions(id) on delete set null,
  payment_method text check (payment_method is null or char_length(trim(payment_method)) > 0),
  installments_count smallint check (installments_count is null or installments_count >= 2),
  installment_amount numeric(14, 2) check (installment_amount is null or installment_amount > 0),
  note text,
  created_at timestamptz not null default now(),
  constraint expenses_name_or_category_check check (
    (name is not null and char_length(trim(name)) > 0)
    or (category is not null and char_length(trim(category)) > 0)
  ),
  constraint expenses_installments_pair_check check (
    (installments_count is null and installment_amount is null)
    or (installments_count is not null and installment_amount is not null)
  )
);

create index if not exists expenses_user_date_idx
  on public.expenses (user_id, expense_date desc, created_at desc);

create index if not exists expenses_budget_idx
  on public.expenses (budget_id);

create index if not exists expenses_subscription_idx
  on public.expenses (subscription_id)
  where subscription_id is not null;

alter table public.expenses enable row level security;

drop policy if exists "Users can view their own expenses" on public.expenses;
create policy "Users can view their own expenses"
  on public.expenses for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own expenses" on public.expenses;
create policy "Users can insert their own expenses"
  on public.expenses for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      budget_id is null
      or exists (
        select 1 from public.budgets b
        where b.id = budget_id and b.user_id = (select auth.uid())
      )
    )
    and (
      subscription_id is null
      or exists (
        select 1 from public.budget_subscriptions s
        where s.id = subscription_id and s.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can update their own expenses" on public.expenses;
create policy "Users can update their own expenses"
  on public.expenses for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      budget_id is null
      or exists (
        select 1 from public.budgets b
        where b.id = budget_id and b.user_id = (select auth.uid())
      )
    )
    and (
      subscription_id is null
      or exists (
        select 1 from public.budget_subscriptions s
        where s.id = subscription_id and s.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can delete their own expenses" on public.expenses;
create policy "Users can delete their own expenses"
  on public.expenses for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 4. COMPRAS EN CUOTAS (Independiente de Budgets)
-- ============================================================
create table if not exists public.budget_installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  budget_id uuid references public.budgets(id) on delete set null,
  name text not null check (char_length(trim(name)) > 0),
  installments_count smallint not null check (installments_count >= 1 and installments_count <= 120),
  installment_amount numeric(14, 2) not null check (installment_amount > 0),
  total_amount numeric(14, 2) generated always as (round((installments_count * installment_amount)::numeric, 2)) stored,
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  due_day smallint check (due_day is null or (due_day >= 1 and due_day <= 31)),
  reminder_enabled boolean not null default false,
  reminder_days_before smallint not null default 3 check (reminder_days_before >= 0 and reminder_days_before <= 30),
  payment_method text check (payment_method is null or char_length(trim(payment_method)) > 0),
  note text,
  created_at timestamptz not null default now(),
  constraint budget_installments_reminder_due_day_check check (
    (not reminder_enabled) or (due_day is not null)
  )
);

-- Migración idempotente: desacoplar budget_id (nullable + on delete set null)
alter table public.budget_installments alter column budget_id drop not null;
alter table public.budget_installments drop constraint if exists budget_installments_budget_id_fkey;
alter table public.budget_installments
  add constraint budget_installments_budget_id_fkey
  foreign key (budget_id) references public.budgets(id) on delete set null;

create index if not exists budget_installments_user_due_idx
  on public.budget_installments (user_id, due_day asc nulls last, created_at desc);

create index if not exists budget_installments_user_budget_idx
  on public.budget_installments (user_id, budget_id, due_day asc nulls last, created_at desc);

create index if not exists budget_installments_budget_idx
  on public.budget_installments (budget_id);

create index if not exists budget_installments_reminders_idx
  on public.budget_installments (due_day, reminder_days_before)
  where reminder_enabled = true and due_day is not null;

alter table public.budget_installments enable row level security;

drop policy if exists "Users can view their own budget installments" on public.budget_installments;
create policy "Users can view their own budget installments"
  on public.budget_installments for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own budget installments" on public.budget_installments;
create policy "Users can insert their own budget installments"
  on public.budget_installments for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      budget_id is null
      or exists (
        select 1 from public.budgets b
        where b.id = budget_id and b.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can update their own budget installments" on public.budget_installments;
create policy "Users can update their own budget installments"
  on public.budget_installments for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      budget_id is null
      or exists (
        select 1 from public.budgets b
        where b.id = budget_id and b.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can delete their own budget installments" on public.budget_installments;
create policy "Users can delete their own budget installments"
  on public.budget_installments for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Cuotas individuales pagas por cada compra en cuotas
create table if not exists public.budget_installment_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  installment_id uuid not null references public.budget_installments(id) on delete cascade,
  installment_number smallint not null check (installment_number >= 1 and installment_number <= 120),
  paid_at date not null default current_date,
  expense_id uuid references public.expenses(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint budget_installment_payments_unique unique (installment_id, installment_number)
);

create index if not exists budget_installment_payments_user_inst_idx
  on public.budget_installment_payments (user_id, installment_id, installment_number asc);

create index if not exists budget_installment_payments_inst_idx
  on public.budget_installment_payments (installment_id);

create index if not exists budget_installment_payments_expense_idx
  on public.budget_installment_payments (expense_id)
  where expense_id is not null;

alter table public.budget_installment_payments enable row level security;

drop policy if exists "Users can view their own installment payments" on public.budget_installment_payments;
create policy "Users can view their own installment payments"
  on public.budget_installment_payments for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own installment payments" on public.budget_installment_payments;
create policy "Users can insert their own installment payments"
  on public.budget_installment_payments for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.budget_installments bi
      where bi.id = installment_id and bi.user_id = (select auth.uid())
    )
    and (
      expense_id is null
      or exists (
        select 1 from public.expenses e
        where e.id = expense_id and e.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can update their own installment payments" on public.budget_installment_payments;
create policy "Users can update their own installment payments"
  on public.budget_installment_payments for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.budget_installments bi
      where bi.id = installment_id and bi.user_id = (select auth.uid())
    )
    and (
      expense_id is null
      or exists (
        select 1 from public.expenses e
        where e.id = expense_id and e.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users can delete their own installment payments" on public.budget_installment_payments;
create policy "Users can delete their own installment payments"
  on public.budget_installment_payments for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 5. NOTIFICACIONES WEB PUSH (Recordatorios en el celular)
-- ============================================================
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

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Users can view their own push subscriptions" on public.push_subscriptions;
create policy "Users can view their own push subscriptions"
  on public.push_subscriptions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own push subscriptions" on public.push_subscriptions;
create policy "Users can insert their own push subscriptions"
  on public.push_subscriptions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own push subscriptions" on public.push_subscriptions;
create policy "Users can update their own push subscriptions"
  on public.push_subscriptions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own push subscriptions" on public.push_subscriptions;
create policy "Users can delete their own push subscriptions"
  on public.push_subscriptions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Registro de recordatorios enviados (evita notificaciones duplicadas por vencimiento)
create table if not exists public.installment_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  installment_id uuid not null references public.budget_installments(id) on delete cascade,
  due_date date not null,
  sent_at timestamptz not null default now(),
  constraint installment_reminder_logs_unique unique (installment_id, due_date)
);

create index if not exists installment_reminder_logs_user_idx
  on public.installment_reminder_logs (user_id);

create index if not exists installment_reminder_logs_inst_due_idx
  on public.installment_reminder_logs (installment_id, due_date);

alter table public.installment_reminder_logs enable row level security;

drop policy if exists "Users can view their own installment reminder logs" on public.installment_reminder_logs;
create policy "Users can view their own installment reminder logs"
  on public.installment_reminder_logs for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Registro de avisos enviados para suscripciones de prueba (evita duplicados)
create table if not exists public.subscription_trial_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid not null references public.budget_subscriptions(id) on delete cascade,
  trial_ends_at date not null,
  sent_at timestamptz not null default now(),
  constraint subscription_trial_reminder_logs_unique unique (subscription_id, trial_ends_at)
);

create index if not exists subscription_trial_reminder_logs_user_idx
  on public.subscription_trial_reminder_logs (user_id);

create index if not exists subscription_trial_reminder_logs_sub_end_idx
  on public.subscription_trial_reminder_logs (subscription_id, trial_ends_at);

alter table public.subscription_trial_reminder_logs enable row level security;

drop policy if exists "Users can view their own subscription trial reminder logs" on public.subscription_trial_reminder_logs;
create policy "Users can view their own subscription trial reminder logs"
  on public.subscription_trial_reminder_logs for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Registro de avisos de cobro enviados para suscripciones (evita duplicados por ciclo)
create table if not exists public.subscription_billing_reminder_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid not null references public.budget_subscriptions(id) on delete cascade,
  billing_date date not null,
  sent_at timestamptz not null default now(),
  constraint subscription_billing_reminder_logs_unique unique (subscription_id, billing_date)
);

create index if not exists subscription_billing_reminder_logs_user_idx
  on public.subscription_billing_reminder_logs (user_id);

create index if not exists subscription_billing_reminder_logs_sub_date_idx
  on public.subscription_billing_reminder_logs (subscription_id, billing_date);

alter table public.subscription_billing_reminder_logs enable row level security;

drop policy if exists "Users can view their own subscription billing reminder logs" on public.subscription_billing_reminder_logs;
create policy "Users can view their own subscription billing reminder logs"
  on public.subscription_billing_reminder_logs for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 6. BALANCE INICIAL POR MEDIO DE PAGO
-- ============================================================
create table if not exists public.initial_balances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  payment_method text not null check (char_length(trim(payment_method)) > 0),
  payment_method_key text generated always as (lower(trim(payment_method))) stored,
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint initial_balances_user_method_currency_unique unique (user_id, payment_method_key, currency)
);

-- Migración idempotente: moneda en balance inicial (ARS / USD) y unicidad por (usuario, medio, moneda)
alter table public.initial_balances
  add column if not exists currency text not null default 'ARS';
alter table public.initial_balances drop constraint if exists initial_balances_currency_check;
alter table public.initial_balances
  add constraint initial_balances_currency_check
  check (currency in ('ARS', 'USD'));
alter table public.initial_balances drop constraint if exists initial_balances_user_method_unique;
alter table public.initial_balances drop constraint if exists initial_balances_user_method_currency_unique;
alter table public.initial_balances
  add constraint initial_balances_user_method_currency_unique
  unique (user_id, payment_method_key, currency);

create index if not exists initial_balances_user_idx
  on public.initial_balances (user_id, created_at desc);

alter table public.initial_balances enable row level security;

drop policy if exists "Users can view their own initial balances" on public.initial_balances;
create policy "Users can view their own initial balances"
  on public.initial_balances for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own initial balances" on public.initial_balances;
create policy "Users can insert their own initial balances"
  on public.initial_balances for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own initial balances" on public.initial_balances;
create policy "Users can update their own initial balances"
  on public.initial_balances for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own initial balances" on public.initial_balances;
create policy "Users can delete their own initial balances"
  on public.initial_balances for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================
-- 7. CONFIGURACIÓN DE CUOTAS (Límite mensual de advertencia)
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
  on public.installment_settings for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own installment settings" on public.installment_settings;
create policy "Users can insert their own installment settings"
  on public.installment_settings for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own installment settings" on public.installment_settings;
create policy "Users can update their own installment settings"
  on public.installment_settings for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own installment settings" on public.installment_settings;
create policy "Users can delete their own installment settings"
  on public.installment_settings for delete
  to authenticated
  using ((select auth.uid()) = user_id);
