-- ============================================================
-- LockIn — Supabase Database Schema
-- Run this in the Supabase SQL editor to set up the database
-- ============================================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ─── USERS ───────────────────────────────────────────────────────────────────
create table public.users (
  id                  uuid primary key references auth.users(id) on delete cascade,
  email               text not null,
  name                text not null default '',
  avatar_url          text,
  created_at          timestamptz default now(),
  wake_time           text default '06:00',
  sleep_time          text default '22:30',
  timezone            text default 'UTC',
  work_start          text default '09:00',
  work_end            text default '17:00',
  work_days           int[] default '{1,2,3,4,5}',
  has_commute         boolean default false,
  commute_minutes     int default 0,
  meal_prep           text default 'cook' check (meal_prep in ('cook', 'order', 'both')),
  rest_days           int[] default '{}',
  onboarding_complete boolean default false
);

-- Auto-create user row on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.users (id, email, name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── GOALS ───────────────────────────────────────────────────────────────────
create table public.goals (
  id               uuid primary key default uuid_generate_v4(),
  user_id          uuid not null references public.users(id) on delete cascade,
  title            text not null,
  description      text default '',
  category         text not null check (category in ('health','skills','career','finance','personal','learning','creative')),
  horizon          text not null check (horizon in ('1-3mo','3-6mo','6-12mo')),
  target_date      date not null,
  success_criteria text default '',
  baseline         text default '',
  weekly_hours       numeric default 5,
  status             text default 'active' check (status in ('active','paused','completed','archived')),
  priority_rank      int default 1,
  progress_percent   int default 0 check (progress_percent between 0 and 100),
  fixed_timing       boolean default false,
  fixed_start_time   text,
  fixed_end_time     text,
  plan_content       text,
  plan_approved      boolean default false,
  created_at         timestamptz default now()
);

-- Migration (run if table already exists):
-- alter table public.goals add column if not exists fixed_timing boolean default false;
-- alter table public.goals add column if not exists fixed_start_time text;
-- alter table public.goals add column if not exists fixed_end_time text;
-- alter table public.goals add column if not exists plan_content text;
-- alter table public.goals add column if not exists plan_approved boolean default false;

-- alter table public.schedule_templates add column if not exists start_date date not null default current_date;
-- To add milestones table: run the milestones DDL block above on existing databases

create index on public.goals (user_id, status);

-- ─── SCHEDULE TEMPLATES ───────────────────────────────────────────────────────
create table public.schedule_templates (
  id           uuid primary key default uuid_generate_v4(),
  user_id      uuid not null references public.users(id) on delete cascade,
  generated_at timestamptz default now(),
  start_date   date not null default current_date,
  version      int default 1,
  is_active    boolean default true,
  ai_rationale text
);

create index on public.schedule_templates (user_id, is_active);

-- ─── TIME BLOCKS ──────────────────────────────────────────────────────────────
create table public.time_blocks (
  id          uuid primary key default uuid_generate_v4(),
  template_id uuid not null references public.schedule_templates(id) on delete cascade,
  day_of_week int not null check (day_of_week between 0 and 6),
  start_time  text not null,
  end_time    text not null,
  title       text not null,
  type        text not null check (type in ('sleep','work','meal','goal_task','habit','free','exercise','commute')),
  goal_id     uuid references public.goals(id) on delete set null,
  color       text
);

create index on public.time_blocks (template_id);

-- ─── DAILY TASKS ──────────────────────────────────────────────────────────────
create table public.daily_tasks (
  id                uuid primary key default uuid_generate_v4(),
  user_id           uuid not null references public.users(id) on delete cascade,
  date              date not null,
  title             text not null,
  description       text,
  goal_id           uuid references public.goals(id) on delete set null,
  goal_title        text,
  goal_category     text,
  start_time        text,
  end_time          text,
  estimated_minutes int default 30,
  actual_minutes    int,
  status            text default 'pending' check (status in ('pending','done','skipped','partial')),
  skip_reason       text,
  completed_at      timestamptz,
  "order"           int default 0
);

create index on public.daily_tasks (user_id, date);
create index on public.daily_tasks (user_id, status);

-- ─── HABITS ───────────────────────────────────────────────────────────────────
create table public.habits (
  id                   uuid primary key default uuid_generate_v4(),
  user_id              uuid not null references public.users(id) on delete cascade,
  title                text not null,
  icon                 text default '✅',
  target_frequency     text default 'daily' check (target_frequency in ('daily','weekly')),
  target_days_per_week int default 7,
  streak_current       int default 0,
  streak_best          int default 0,
  linked_goal_id       uuid references public.goals(id) on delete set null,
  is_active            boolean default true
);

create index on public.habits (user_id, is_active);

-- ─── CHECK-INS ────────────────────────────────────────────────────────────────
create table public.check_ins (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid not null references public.users(id) on delete cascade,
  week_start      date not null,
  score           int check (score between 1 and 5),
  reflection_text text,
  ai_feedback     text,
  created_at      timestamptz default now()
);

create index on public.check_ins (user_id, week_start);

-- ─── MILESTONES ────────────────────────────────────────────────────────────────
create table public.milestones (
  id                    uuid primary key default uuid_generate_v4(),
  goal_id               uuid not null references public.goals(id) on delete cascade,
  user_id               uuid not null references public.users(id) on delete cascade,
  milestone_number      int not null,
  phase_name            text not null,
  phase_tag             text not null check (phase_tag in ('rewiring','myelin','automaticity','mastery')),
  neuroscience_note     text,
  start_date            date not null,
  target_date           date not null,
  status                text default 'pending' check (status in ('pending','active','assessed')),
  completion_rate       numeric,
  consistency_score     numeric,
  ai_assessment         text,
  brain_insight         text,
  next_phase_guidance   jsonb,
  next_milestone_context text,
  assessed_at           timestamptz,
  created_at            timestamptz default now()
);

create index on public.milestones (user_id, status);
create index on public.milestones (goal_id);

-- ─── ROW LEVEL SECURITY ───────────────────────────────────────────────────────
alter table public.users            enable row level security;
alter table public.goals            enable row level security;
alter table public.schedule_templates enable row level security;
alter table public.time_blocks      enable row level security;
alter table public.daily_tasks      enable row level security;
alter table public.habits           enable row level security;
alter table public.check_ins        enable row level security;

-- Users can only read/write their own data
create policy "users: own data" on public.users for all using (auth.uid() = id);
create policy "goals: own data" on public.goals for all using (auth.uid() = user_id);
create policy "schedule_templates: own data" on public.schedule_templates for all using (auth.uid() = user_id);
create policy "time_blocks: own template" on public.time_blocks for all using (
  exists (select 1 from public.schedule_templates where id = template_id and user_id = auth.uid())
);
create policy "daily_tasks: own data" on public.daily_tasks for all using (auth.uid() = user_id);
create policy "habits: own data" on public.habits for all using (auth.uid() = user_id);
create policy "check_ins: own data" on public.check_ins for all using (auth.uid() = user_id);
alter table public.milestones enable row level security;
create policy "milestones: own data" on public.milestones for all using (auth.uid() = user_id);
