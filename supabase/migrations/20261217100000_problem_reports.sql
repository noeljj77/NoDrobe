-- =====================================================================
-- Problem reports: what went wrong in the app (a screen, a step and the
-- error's message), so a fault on someone's phone can be found without
-- guessing. Never photos or wardrobe contents. Each user can add, read and
-- delete only their own; only the newest 200 per user are kept.
-- =====================================================================

create table public.problem_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  area text not null check (char_length(area) between 1 and 80),
  message text not null check (char_length(message) between 1 and 500),
  detail text check (detail is null or char_length(detail) <= 4000),
  app_version text check (app_version is null or char_length(app_version) <= 40),
  device text check (device is null or char_length(device) <= 300)
);

create index problem_reports_user_created on public.problem_reports (user_id, created_at desc);

revoke all on public.problem_reports from anon, authenticated;
grant select, delete on public.problem_reports to authenticated;
grant insert (area, message, detail, app_version, device) on public.problem_reports to authenticated;

alter table public.problem_reports enable row level security;

create policy "problem reports: read own" on public.problem_reports
  for select to authenticated using (user_id = (select auth.uid()));
create policy "problem reports: create own" on public.problem_reports
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "problem reports: delete own" on public.problem_reports
  for delete to authenticated using (user_id = (select auth.uid()));

-- Keep the newest 200 per user.
create or replace function private.trim_problem_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.problem_reports
  where user_id = new.user_id
    and id in (
      select id from public.problem_reports
      where user_id = new.user_id
      order by created_at desc, id desc
      offset 200
    );
  return null;
end;
$$;
revoke all on function private.trim_problem_reports() from public;

create trigger problem_reports_trim
  after insert on public.problem_reports
  for each row execute function private.trim_problem_reports();
