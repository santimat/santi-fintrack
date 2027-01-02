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
