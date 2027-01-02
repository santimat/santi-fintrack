-- Identificador de servicio popular e ícono Lucide para suscripciones.

begin;

alter table public.subscriptions
  add column if not exists service_key text;

alter table public.subscriptions
  add column if not exists icon text;

commit;
