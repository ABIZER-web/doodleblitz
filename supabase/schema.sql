-- DoodleBlitz Supabase Schema (Postgres + Realtime + RLS)
-- Run this once in your Supabase Dashboard -> SQL Editor

create table if not exists public.rooms (
  code text primary key,
  name text not null,
  is_private boolean not null default false,
  owner_id text not null,
  max_players integer not null default 10 check (max_players between 2 and 30),
  mode_id text not null default 'classic',
  draw_time integer not null default 80,
  rounds integer not null default 3,
  max_hints integer not null default 2,
  category text not null default 'All Categories',
  phase text not null default 'lobby',
  round integer not null default 1,
  drawer_id text,
  current_word text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.room_players (
  room_code text not null references public.rooms(code) on delete cascade,
  player_id text not null,
  name text not null,
  avatar jsonb not null default '{}'::jsonb,
  score integer not null default 0,
  is_owner boolean not null default false,
  disconnected boolean not null default false,
  kick_votes text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (room_code, player_id)
);

create index if not exists idx_rooms_updated on public.rooms (updated_at desc);
create index if not exists idx_room_players_score on public.room_players (room_code, score desc);

-- Enable Row Level Security
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;

-- Grant Data API access to anon and authenticated roles
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.rooms to anon, authenticated;
grant select, insert, update, delete on public.room_players to anon, authenticated;

-- RLS Policies for rooms
drop policy if exists "rooms_select_all" on public.rooms;
create policy "rooms_select_all" on public.rooms
  for select to anon, authenticated using (true);

drop policy if exists "rooms_insert_all" on public.rooms;
create policy "rooms_insert_all" on public.rooms
  for insert to anon, authenticated with check (true);

drop policy if exists "rooms_update_all" on public.rooms;
create policy "rooms_update_all" on public.rooms
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "rooms_delete_all" on public.rooms;
create policy "rooms_delete_all" on public.rooms
  for delete to anon, authenticated using (true);

-- RLS Policies for room_players
drop policy if exists "room_players_select_all" on public.room_players;
create policy "room_players_select_all" on public.room_players
  for select to anon, authenticated using (true);

drop policy if exists "room_players_insert_all" on public.room_players;
create policy "room_players_insert_all" on public.room_players
  for insert to anon, authenticated with check (true);

drop policy if exists "room_players_update_all" on public.room_players;
create policy "room_players_update_all" on public.room_players
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "room_players_delete_all" on public.room_players;
create policy "room_players_delete_all" on public.room_players
  for delete to anon, authenticated using (true);

-- Enable Realtime on rooms and room_players
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_players'
  ) then
    alter publication supabase_realtime add table public.room_players;
  end if;
end $$;

-- Global Leaderboards (Daily / Weekly / Monthly)
create table if not exists public.leaderboard_entries (
  id uuid primary key default gen_random_uuid(),
  player_id text not null,
  name text not null,
  avatar jsonb not null default '{}'::jsonb,
  high_score integer not null default 0,
  rounds_played integer not null default 1,
  played_at timestamptz not null default now()
);

create index if not exists idx_leaderboard_played_at on public.leaderboard_entries (played_at desc, high_score desc);

alter table public.leaderboard_entries enable row level security;
grant select, insert on public.leaderboard_entries to anon, authenticated;

drop policy if exists "leaderboard_select_all" on public.leaderboard_entries;
create policy "leaderboard_select_all" on public.leaderboard_entries
  for select to anon, authenticated using (true);

drop policy if exists "leaderboard_insert_all" on public.leaderboard_entries;
create policy "leaderboard_insert_all" on public.leaderboard_entries
  for insert to anon, authenticated with check (true);
