-- Mission Control — durable leaderboard + team rooms.
--
-- Lives in its own schema so the game can share a Supabase project with another
-- application without touching that application's tables in `public`.
--
-- After applying, expose the schema to PostgREST (once per project):
--   alter role authenticator set pgrst.db_schemas = 'public, graphql_public, mission_control';
--   notify pgrst, 'reload config';

create schema if not exists mission_control;

comment on schema mission_control is
  'Mission Control space game: shared leaderboard and team rooms. Isolated from the host application tables in public.';

create table if not exists mission_control.scores (
  id text primary key,
  mission_name text not null,
  scenario_id text not null,
  scenario_name text not null default '',
  difficulty text not null check (difficulty in ('cadet','engineer','director')),
  score integer not null check (score between 0 and 100),
  grade text not null default '',
  team_size integer not null default 1 check (team_size between 1 and 4),
  crew jsonb not null default '[]'::jsonb,
  sandbox boolean not null default false,
  challenge_code text,
  at bigint not null,
  created_at timestamptz not null default now()
);

-- Global board: highest score, newest first.
create index if not exists scores_rank_idx
  on mission_control.scores (score desc, at desc);
-- Challenge standings break ties by who reached the score first.
create index if not exists scores_challenge_idx
  on mission_control.scores (challenge_code, score desc, at asc)
  where challenge_code is not null;
create index if not exists scores_scenario_idx
  on mission_control.scores (scenario_id, difficulty, score desc);

create table if not exists mission_control.rooms (
  code text primary key,
  state jsonb not null,
  -- Monotonic guard for compare-and-swap updates, so concurrent crew edits
  -- cannot silently overwrite one another.
  version bigint not null default 1,
  presence jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists rooms_updated_idx on mission_control.rooms (updated_at);

-- Server-side access only. The browser never receives the service key, and
-- anon/authenticated are granted nothing, so RLS has no policy to satisfy.
alter table mission_control.scores enable row level security;
alter table mission_control.rooms enable row level security;

revoke all on schema mission_control from public, anon, authenticated;
revoke all on all tables in schema mission_control from public, anon, authenticated;
grant usage on schema mission_control to service_role;
grant select, insert, update, delete on all tables in schema mission_control to service_role;

create or replace function mission_control.prune_rooms(max_age interval default interval '6 hours')
returns integer
language plpgsql
security definer
set search_path = mission_control
as $$
declare
  deleted_count integer;
begin
  delete from mission_control.rooms where updated_at < now() - max_age;
  get diagnostics deleted_count = row_count;
  return deleted_count;
end $$;

revoke all on function mission_control.prune_rooms(interval) from public, anon, authenticated;
grant execute on function mission_control.prune_rooms(interval) to service_role;