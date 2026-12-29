-- Rendimientos anuales (TNA) por Billetera: sincronizado (ArgentinaDatos) o manual.

begin;

alter table public.wallets
  add column if not exists yield_mode text not null default 'none',
  add column if not exists yield_provider text,
  add column if not exists yield_tna numeric(6, 2);

alter table public.wallets
  drop constraint if exists wallets_yield_mode_check;
alter table public.wallets
  add constraint wallets_yield_mode_check
    check (yield_mode in ('none', 'synced', 'manual'));

alter table public.wallets
  drop constraint if exists wallets_yield_provider_check;
alter table public.wallets
  add constraint wallets_yield_provider_check
    check (yield_provider is null or char_length(trim(yield_provider)) > 0);

alter table public.wallets
  drop constraint if exists wallets_yield_tna_check;
alter table public.wallets
  add constraint wallets_yield_tna_check
    check (yield_tna is null or (yield_tna > 0 and yield_tna <= 1000));

alter table public.wallets
  drop constraint if exists wallets_yield_config_check;
alter table public.wallets
  add constraint wallets_yield_config_check
    check (
      (yield_mode = 'none' and yield_provider is null and yield_tna is null)
      or (yield_mode = 'synced' and yield_provider is not null)
      or (yield_mode = 'manual' and yield_tna is not null and yield_tna > 0)
    );

commit;
