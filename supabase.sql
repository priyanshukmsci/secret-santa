-- Secret Santa Guessing Game: database setup for Supabase.
-- Paste this whole file into Supabase → SQL Editor → New query → Run. Run it once.
--
-- What it does:
--   * game_config: a single row with `revealed` (the host flips it in Table Editor).
--   * submissions: one row per player. Unreadable until revealed; insert-only, so entries lock.
--   * ss_submitted_names(): public list of who has locked in (names only, no answers).

-- Players (keep in sync with PLAYERS in config.js)
create or replace function public.ss_players()
returns text[] language sql immutable as $$
  select array['Surabhi','Jaspreet','Rizwana','Felica','Shilpa',
               'Jalal','Ashwin','Kevin','Priyanshu','Raj']
$$;

-- Reveal switch
create table public.game_config (
  id int primary key default 1 check (id = 1),
  revealed boolean not null default false
);
insert into public.game_config (id, revealed) values (1, false);

create or replace function public.ss_revealed()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select revealed from public.game_config where id = 1), false)
$$;

-- Guesses must be: one per other player except the one you gift,
-- never yourself as a giver, never a person as their own Santa, no giver used twice.
create or replace function public.ss_valid_guesses(p_name text, p_santa_for text, g jsonb)
returns boolean language sql immutable as $$
  select jsonb_typeof(g) = 'object'
    and (select count(*) from jsonb_object_keys(g)) = cardinality(public.ss_players()) - 1
    and (select bool_and(k = any(public.ss_players()) and k <> p_santa_for)
           from jsonb_object_keys(g) as k)
    and (select bool_and(v = any(public.ss_players()) and v <> p_name and v <> k)
           from jsonb_each_text(g) as e(k, v))
    and (select count(distinct v) from jsonb_each_text(g) as e(k, v))
          = cardinality(public.ss_players()) - 1
$$;

create table public.submissions (
  name text primary key check (name = any(public.ss_players())),
  santa_for text not null check (santa_for = any(public.ss_players()) and santa_for <> name),
  guesses jsonb not null,
  submitted_at timestamptz not null default now(),
  constraint valid_guesses check (public.ss_valid_guesses(name, santa_for, guesses))
);

-- Who has locked in (names only). Runs with owner rights, so it can see names before the reveal.
create or replace function public.ss_submitted_names()
returns setof text language sql stable security definer set search_path = public as $$
  select name from public.submissions order by submitted_at
$$;

-- ---------- Security ----------
-- Visitors to the site use the `anon` role. Start from no access, then allow only what's needed.
revoke all on public.game_config from anon, authenticated;
revoke all on public.submissions from anon, authenticated;

grant select on public.game_config to anon, authenticated;
grant select on public.submissions to anon, authenticated;
grant insert (name, santa_for, guesses) on public.submissions to anon, authenticated;

revoke all on function public.ss_submitted_names() from public;
grant execute on function public.ss_submitted_names() to anon, authenticated;
grant execute on function public.ss_revealed() to anon, authenticated;

alter table public.game_config enable row level security;
alter table public.submissions enable row level security;

-- Anyone can see whether results are revealed. Nobody can change it from the site.
create policy "read reveal flag" on public.game_config
  for select to anon, authenticated using (true);

-- Players can add their entry only before the reveal. There are no update or delete policies,
-- and name is the primary key, so each player gets exactly one entry and it can't be changed.
create policy "submit before reveal" on public.submissions
  for insert to anon, authenticated with check (not public.ss_revealed());

-- Entries can be read only after the reveal.
create policy "read after reveal" on public.submissions
  for select to anon, authenticated using (public.ss_revealed());
