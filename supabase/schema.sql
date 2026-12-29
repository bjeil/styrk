-- Styrk database schema (eget Postgres-skjema slik at flere apper kan dele Supabase-prosjekt).
-- Kjør dette skriptet i Supabase Dashboard -> SQL Editor (idempotent).
-- Husk også å legge til «styrk» under Project Settings -> API -> Exposed schemas.

create schema if not exists styrk;

create table if not exists styrk.exercises (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('strength', 'cardio')),
  strength_kind text check (strength_kind is null or strength_kind in ('base', 'isolation')),
  body_part text check (body_part is null or body_part in ('legs', 'core', 'chest', 'back', 'shoulders', 'arms')),
  notes text,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  constraint exercises_cardio_null_fields check (
    (type = 'cardio' and strength_kind is null and body_part is null)
    or (type = 'strength')
  )
);

create index if not exists exercises_user_id_idx on styrk.exercises(user_id);
create index if not exists exercises_user_updated_idx on styrk.exercises(user_id, updated_at);

create table if not exists styrk.workouts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  description text,
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

alter table styrk.workouts add column if not exists description text;

create index if not exists workouts_user_id_idx on styrk.workouts(user_id);
create index if not exists workouts_user_updated_idx on styrk.workouts(user_id, updated_at);

create table if not exists styrk.sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  type text not null check (type in ('strength', 'cardio')),
  workout_id uuid null references styrk.workouts(id) on delete set null,
  name text not null,
  items jsonb not null default '[]'::jsonb,
  rating int check (rating is null or (rating between 1 and 10)),
  comment text not null default '',
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create index if not exists sessions_user_id_idx on styrk.sessions(user_id);
create index if not exists sessions_user_date_idx on styrk.sessions(user_id, date);
create index if not exists sessions_workout_id_idx on styrk.sessions(workout_id);
create index if not exists sessions_user_updated_idx on styrk.sessions(user_id, updated_at);

-- Server-side last-write-wins beskyttelse: hindrer at en eldre offline-rad
-- overskriver en nyere skyrad ved samtidige oppdateringer.
create or replace function styrk.enforce_lww_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists exercises_lww_guard on styrk.exercises;
create trigger exercises_lww_guard
  before update on styrk.exercises
  for each row execute function styrk.enforce_lww_updated_at();

drop trigger if exists workouts_lww_guard on styrk.workouts;
create trigger workouts_lww_guard
  before update on styrk.workouts
  for each row execute function styrk.enforce_lww_updated_at();

drop trigger if exists sessions_lww_guard on styrk.sessions;
create trigger sessions_lww_guard
  before update on styrk.sessions
  for each row execute function styrk.enforce_lww_updated_at();

-- Tilganger (minste privilegium: anon trenger ikke tilgang til styrk-skjemaet)
revoke usage on schema styrk from anon;
grant usage on schema styrk to authenticated;
grant select, insert, update, delete on all tables in schema styrk to authenticated;

-- Row Level Security (eier-policyer).
alter table styrk.exercises enable row level security;
alter table styrk.workouts enable row level security;
alter table styrk.sessions enable row level security;

drop policy if exists exercises_select_own on styrk.exercises;
drop policy if exists exercises_insert_own on styrk.exercises;
drop policy if exists exercises_update_own on styrk.exercises;
drop policy if exists exercises_delete_own on styrk.exercises;

create policy exercises_select_own on styrk.exercises for select using (user_id = (select auth.uid()));
create policy exercises_insert_own on styrk.exercises for insert with check (user_id = (select auth.uid()));
create policy exercises_update_own on styrk.exercises for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy exercises_delete_own on styrk.exercises for delete using (user_id = (select auth.uid()));

drop policy if exists workouts_select_own on styrk.workouts;
drop policy if exists workouts_insert_own on styrk.workouts;
drop policy if exists workouts_update_own on styrk.workouts;
drop policy if exists workouts_delete_own on styrk.workouts;

create policy workouts_select_own on styrk.workouts for select using (user_id = (select auth.uid()));
create policy workouts_insert_own on styrk.workouts for insert with check (user_id = (select auth.uid()));
create policy workouts_update_own on styrk.workouts for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy workouts_delete_own on styrk.workouts for delete using (user_id = (select auth.uid()));

drop policy if exists sessions_select_own on styrk.sessions;
drop policy if exists sessions_insert_own on styrk.sessions;
drop policy if exists sessions_update_own on styrk.sessions;
drop policy if exists sessions_delete_own on styrk.sessions;

create policy sessions_select_own on styrk.sessions for select using (user_id = (select auth.uid()));
create policy sessions_insert_own on styrk.sessions for insert with check (user_id = (select auth.uid()));
create policy sessions_update_own on styrk.sessions for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy sessions_delete_own on styrk.sessions for delete using (user_id = (select auth.uid()));
