-- Sistema de Feedback de usuarios + Bandeja admin
-- Solo el usuario creador puede ver sus propios envíos; la cuenta admin puede leer,
-- actualizar el estado y eliminar cualquier registro.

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
