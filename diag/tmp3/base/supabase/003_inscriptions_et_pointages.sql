-- Sideout · étape 2a : les joueurs s'inscrivent et entrent les pointages (fonctions contrôlées par le serveur)
-- Un joueur ne modifie jamais le tournoi directement : il appelle une de ces fonctions, qui vérifie qui il est
-- et ne change que la partie permise (son équipe, ou un match où son équipe joue ou arbitre).

-- Courriels des coéquipiers invités (jamais dans le document public du tournoi)
create table if not exists public.team_invites (
  event_id text not null references public.events(id) on delete cascade,
  placeholder text not null,
  email text not null,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, placeholder)
);
create index if not exists team_invites_email_idx on public.team_invites(lower(email));
create index if not exists team_invites_by_idx on public.team_invites(invited_by);
alter table public.team_invites enable row level security;
drop policy if exists "voir mes invitations envoyées" on public.team_invites;
create policy "voir mes invitations envoyées" on public.team_invites for select to authenticated
  using (invited_by = (select auth.uid()) or private.is_org_admin((select e.org_id from public.events e where e.id = event_id)));

-- Outils internes
create or replace function private.team_of(d jsonb, who text)
returns text language sql immutable as $$
  select k from jsonb_each(coalesce(d->'teams', '{}'::jsonb)) t(k, v) where (v->'players') ? who limit 1;
$$;
create or replace function private.clean_users(u jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, jsonb_strip_nulls(jsonb_build_object(
    'id', k, 'first', left(coalesce(v->>'first', ''), 60), 'last', left(coalesce(v->>'last', ''), 60),
    'name', left(coalesce(v->>'name', ''), 120), 'guest', case when (v->>'guest')::boolean then true end,
    'invite', case when (v->>'invite')::boolean then true end))), '{}'::jsonb)
  from jsonb_each(coalesce(u, '{}'::jsonb)) x(k, v) where k ~ '^[A-Za-z0-9-]{2,40}$';
$$;
create or replace function private.norm(t text) returns text language sql immutable as $$ select lower(regexp_replace(trim(coalesce(t, '')), '\s+', ' ', 'g')); $$;

-- 1. Inscrire une équipe
create or replace function public.register_team(p_event text, p_div text, p_team jsonb, p_users jsonb default '{}', p_invites jsonb default '[]')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); d jsonb; i int; dv jsonb; tid text := p_team->>'id'; nm text := left(trim(coalesce(p_team->>'name', '')), 60);
  pl jsonb := coalesce(p_team->'players', '[]'::jsonb); isfull boolean; t jsonb; pr record; inv jsonb; ver bigint;
begin
  if me is null then raise exception 'auth' using errcode = '28000'; end if;
  select data into d from events where id = p_event and listed for update;
  if d is null then raise exception 'event' using errcode = 'P0002'; end if;
  if not coalesce((d->'ev'->>'regOpen')::boolean, false) or coalesce((d->'ev'->>'started')::boolean, false) then raise exception 'closed' using errcode = 'P0001'; end if;
  if jsonb_typeof(pl) <> 'array' or not pl ? me::text or jsonb_array_length(pl) > 20 then raise exception 'players' using errcode = 'P0001'; end if;
  if private.team_of(d, me::text) is not null then raise exception 'already' using errcode = 'P0001'; end if;
  if tid is null or tid !~ '^t[a-z0-9]{4,20}$' or (d->'teams') ? tid then raise exception 'id' using errcode = 'P0001'; end if;
  if nm = '' then raise exception 'name' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_each(coalesce(d->'teams', '{}')) x(k, v) where v->>'ev' = p_event and private.norm(v->>'name') = private.norm(nm)) then raise exception 'taken' using errcode = 'P0001'; end if;
  select ord - 1, v into i, dv from jsonb_array_elements(d->'ev'->'divs') with ordinality a(v, ord) where v->>'id' = p_div;
  if dv is null then raise exception 'div' using errcode = 'P0001'; end if;
  isfull := jsonb_array_length(coalesce(dv->'teams', '[]')) >= coalesce((dv->>'max')::int, 9999);
  t := jsonb_build_object('id', tid, 'name', nm, 'ev', p_event, 'div', p_div, 'captain', me::text, 'players', pl, 'strength', random(),
    'paid', coalesce((dv->>'price')::numeric, 0) = 0, 'method', case when coalesce((d->'ev'->>'online')::boolean, true) then 'PayPal' else 'Interac' end,
    'note', '', 'at', (extract(epoch from now()) * 1000)::bigint, 'test', false);
  d := jsonb_set(d, array['teams', tid], t, true);
  d := jsonb_set(d, array['ev', 'divs', i::text, case when isfull then 'wait' else 'teams' end],
    coalesce(dv->case when isfull then 'wait' else 'teams' end, '[]'::jsonb) || to_jsonb(tid));
  d := jsonb_set(d, '{users}', coalesce(d->'users', '{}') || (private.clean_users(p_users) - me::text), true);
  select first, last, name into pr from profiles where id = me;
  d := jsonb_set(d, array['users', me::text], jsonb_build_object('id', me::text, 'first', coalesce(pr.first, ''), 'last', coalesce(pr.last, ''), 'name', coalesce(pr.name, '')), true);
  update events set data = d where id = p_event returning version into ver;
  for inv in select * from jsonb_array_elements(coalesce(p_invites, '[]')) loop
    if inv->>'email' ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and pl ? (inv->>'id') then
      insert into team_invites(event_id, placeholder, email, invited_by) values (p_event, inv->>'id', lower(inv->>'email'), me) on conflict do nothing;
    end if;
  end loop;
  return jsonb_build_object('version', ver, 'waitlist', isfull, 'pos', case when isfull then jsonb_array_length(coalesce(dv->'wait', '[]')) + 1 else null end);
end $$;

-- 2. Modifier son équipe (nom, joueurs) avant le début du tournoi
create or replace function public.edit_roster(p_event text, p_team text, p_name text, p_players jsonb, p_users jsonb default '{}', p_invites jsonb default '[]')
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); d jsonb; t jsonb; nm text := left(trim(coalesce(p_name, '')), 60); inv jsonb; ver bigint;
begin
  if me is null then raise exception 'auth' using errcode = '28000'; end if;
  select data into d from events where id = p_event for update;
  if d is null then raise exception 'event' using errcode = 'P0002'; end if;
  t := d->'teams'->p_team;
  if t is null or not (t->'players') ? me::text then raise exception 'not your team' using errcode = '42501'; end if;
  if coalesce((d->'ev'->>'started')::boolean, false) then raise exception 'started' using errcode = 'P0001'; end if;
  if nm = '' or jsonb_typeof(p_players) <> 'array' or jsonb_array_length(p_players) > 20 then raise exception 'roster' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_each(d->'teams') x(k, v) where k <> p_team and v->>'ev' = p_event and private.norm(v->>'name') = private.norm(nm)) then raise exception 'taken' using errcode = 'P0001'; end if;
  t := t || jsonb_build_object('name', nm, 'players', p_players, 'captain', case when p_players ? (t->>'captain') then t->>'captain' else p_players->>0 end);
  d := jsonb_set(d, array['teams', p_team], t);
  d := jsonb_set(d, '{users}', coalesce(d->'users', '{}') || (private.clean_users(p_users) - me::text), true);
  update events set data = d where id = p_event returning version into ver;
  for inv in select * from jsonb_array_elements(coalesce(p_invites, '[]')) loop
    if inv->>'email' ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and p_players ? (inv->>'id') then
      insert into team_invites(event_id, placeholder, email, invited_by) values (p_event, inv->>'id', lower(inv->>'email'), me) on conflict do nothing;
    end if;
  end loop;
  return jsonb_build_object('version', ver);
end $$;

-- 3. Pointage d'un match par une équipe qui joue ou arbitre
create or replace function public.match_update(p_event text, p_match text, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); d jsonb; i int; m jsonb; my text; refme boolean; st text := p_patch->>'status'; ver bigint;
  allowed text[] := array['sets', 'status', 'postedAt', 'postedBy', 'postedTeam', 'live', 'disputed', 'log', 'forfeit'];
  k text; oldlog jsonb; newlog jsonb;
begin
  if me is null then raise exception 'auth' using errcode = '28000'; end if;
  select data into d from events where id = p_event for update;
  if d is null then raise exception 'event' using errcode = 'P0002'; end if;
  if not coalesce((d->'ev'->>'started')::boolean, false) then raise exception 'not started' using errcode = 'P0001'; end if;
  select ord - 1, v into i, m from jsonb_array_elements(d->'matches') with ordinality a(v, ord) where v->>'id' = p_match;
  if m is null then raise exception 'match' using errcode = 'P0002'; end if;
  my := case when (d->'teams'->(m->>'home')->'players') ? me::text then m->>'home' when (d->'teams'->(m->>'away')->'players') ? me::text then m->>'away' end;
  refme := (d->'teams'->(m->>'ref')->'players') ? me::text;
  if my is null and not coalesce(refme, false) then raise exception 'not your match' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not k = any(allowed) then raise exception 'field %', k using errcode = '42501'; end if;
  end loop;
  if st is not null then
    if st not in ('posted', 'confirmed') then raise exception 'status' using errcode = '42501'; end if;
    if st = 'posted' and my is null then raise exception 'status' using errcode = '42501'; end if;
    if st = 'confirmed' and my is not null and not (
         (m->>'status' = 'posted' and m->>'postedTeam' is distinct from my and not p_patch ? 'sets')   -- l'adversaire confirme
         or p_patch->>'forfeit' = my) then                                                               -- mon équipe déclare forfait
      raise exception 'confirm' using errcode = '42501'; end if;
  end if;
  if p_patch ? 'forfeit' and p_patch->>'forfeit' is distinct from my then raise exception 'forfeit' using errcode = '42501'; end if;
  if p_patch ? 'postedBy' and p_patch->>'postedBy' <> me::text then raise exception 'postedBy' using errcode = '42501'; end if;
  if p_patch ? 'postedTeam' and p_patch->>'postedTeam' is distinct from my then raise exception 'postedTeam' using errcode = '42501'; end if;
  if p_patch ? 'log' then  -- le journal ne peut que s'allonger d'une ligne
    oldlog := coalesce(m->'log', '[]'); newlog := p_patch->'log';
    if jsonb_typeof(newlog) <> 'array' or jsonb_array_length(newlog) <> jsonb_array_length(oldlog) + 1 or (newlog - (jsonb_array_length(newlog) - 1)) <> oldlog
    then raise exception 'log' using errcode = '42501'; end if;
  end if;
  d := jsonb_set(d, array['matches', i::text], m || p_patch);
  update events set data = d where id = p_event returning version into ver;
  return jsonb_build_object('version', ver);
end $$;

-- 4. À la connexion : les invitations envoyées à mon courriel deviennent mon compte
create or replace function public.claim_invites()
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); em text; r record; d jsonb; n int := 0; pr record;
begin
  if me is null then return 0; end if;
  select lower(email) into em from auth.users where id = me;
  select first, last, name into pr from profiles where id = me;
  for r in select * from team_invites where lower(email) = em loop
    select data into d from events where id = r.event_id for update;
    if d is not null and private.team_of(d, me::text) is null then
      d := replace(d::text, '"' || r.placeholder || '"', '"' || me::text || '"')::jsonb;
      d := jsonb_set(d, array['users', me::text], jsonb_build_object('id', me::text, 'first', coalesce(pr.first, ''), 'last', coalesce(pr.last, ''), 'name', coalesce(pr.name, '')), true);
      update events set data = d where id = r.event_id; n := n + 1;
    end if;
    delete from team_invites where event_id = r.event_id and placeholder = r.placeholder;
  end loop;
  return n;
end $$;

revoke all on function public.register_team(text, text, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.edit_roster(text, text, text, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.match_update(text, text, jsonb) from public, anon;
revoke all on function public.claim_invites() from public, anon;
grant execute on function public.register_team(text, text, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.edit_roster(text, text, text, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.match_update(text, text, jsonb) to authenticated;
grant execute on function public.claim_invites() to authenticated;
revoke all on function private.team_of(jsonb, text) from public; revoke all on function private.clean_users(jsonb) from public; revoke all on function private.norm(text) from public;
