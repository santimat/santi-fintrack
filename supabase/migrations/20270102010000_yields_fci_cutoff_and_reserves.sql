-- Rendimientos FCI por corte horario (16:00 AR), VCP diario y acreditación por bolsillo (ADR 0006)

alter table public.transactions
  add column if not exists transaction_time text;

alter table public.transactions
  drop constraint if exists transactions_time_format_check;

alter table public.transactions
  add constraint transactions_time_format_check
  check (transaction_time is null or transaction_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

alter table public.wallets
  add column if not exists yield_credit_reserves boolean not null default false;

update public.wallets
  set yield_credit_reserves = true
  where yield_mode = 'synced' and yield_provider = 'mercado_pago';
