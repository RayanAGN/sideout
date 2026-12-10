-- Sideout · 18.62 : le numéro d'un joueur seul n'est montré au capitaine qu'une fois le joueur recruté
-- Rayan, 10 déc. 2026 : « pour l'inscription seule, quand un capitaine accepte la demande, c'est là qu'il voit le # de téléphone ».
-- Avant (006) : les capitaines de la catégorie lisaient la ligne entière, numéro compris, avant de recruter.
-- Maintenant :
--   * la colonne phone n'est plus lisible directement par personne (droit de lecture par colonne) ;
--   * free_agent_phones() rend le numéro au joueur lui-même, aux organisateurs du tournoi et au capitaine de l'équipe qui l'a recruté,
--     tant que le joueur est dans cette équipe ;
--   * recruter ne supprime plus la ligne : elle garde l'équipe (team_id) pour que ce capitaine retrouve le numéro plus tard,
--     et free_agent_recruit() rend le numéro tout de suite.
-- À appliquer en même temps que la 18.62 : l'application 18.61 lit la table avec select('*'), refusé une fois la colonne retirée.
-- Projet live : appliquer 006 puis 007 avant de publier la 18.62 ou plus sur sideoutvolley.ca.

alter table public.free_agents add column if not exists team_id text;
alter table public.free_agents add column if not exists recruited_at timestamptz;

-- anon lisait déjà zéro ligne (aucune politique ne le laisse passer) ; on lui retire aussi la table, par prudence.
revoke all on public.free_agents from anon;
revoke select, insert, update, delete on public.free_agents from authenticated;   -- écriture : seulement par les fonctions
grant select (event_id, div_id, user_id, name, note, created_at, team_id, recruited_at) on public.free_agents to authenticated;

create or replace function public.free_agent_phones(p_event text) returns table (user_id uuid, phone text)
language sql stable security definer set search_path = public as $$
  select f.user_id, f.phone from free_agents f join events e on e.id = f.event_id
  where f.event_id = p_event
    and (f.user_id = (select auth.uid())
         or private.is_org_admin(e.org_id)
         or (f.team_id is not null and e.data->'teams'->f.team_id->>'captain' = (select auth.uid())::text
             and (e.data->'teams'->f.team_id->'players') ? f.user_id::text));   -- un joueur qui a quitté l'équipe : plus de numéro
$$;

create or replace function public.free_agent_join(p_event text, p_div text, p_phone text, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); d jsonb; ph text := left(trim(coalesce(p_phone, '')), 25); pr record;
begin
  if me is null then raise exception 'auth' using errcode = '28000'; end if;
  select data into d from events where id = p_event and listed;
  if d is null then raise exception 'event' using errcode = 'P0002'; end if;
  if not coalesce((d->'ev'->>'regOpen')::boolean, false) or coalesce((d->'ev'->>'started')::boolean, false) then raise exception 'closed' using errcode = 'P0001'; end if;
  if not exists (select 1 from jsonb_array_elements(d->'ev'->'divs') x where x->>'id' = p_div) then raise exception 'div' using errcode = 'P0001'; end if;
  if private.team_of(d, me::text) is not null then raise exception 'already' using errcode = 'P0001'; end if;
  if ph !~ '^[0-9 +().-]+$' or length(regexp_replace(ph, '[^0-9]', '', 'g')) < 10 then raise exception 'phone' using errcode = 'P0001'; end if;
  select first, last, name into pr from profiles where id = me;
  insert into free_agents(event_id, div_id, user_id, name, phone, note)
    values (p_event, p_div, me, left(coalesce(nullif(trim(coalesce(pr.first, '') || ' ' || coalesce(pr.last, '')), ''), pr.name, ''), 80), ph, left(trim(coalesce(p_note, '')), 140))
    on conflict (event_id, user_id) do update set div_id = excluded.div_id, phone = excluded.phone, note = excluded.note, name = excluded.name,
      team_id = null, recruited_at = null;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.free_agent_recruit(p_event text, p_user uuid, p_team text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); d jsonb; t jsonb; fa record; org text; ver bigint; pr record;
begin
  if me is null then raise exception 'auth' using errcode = '28000'; end if;
  select data, org_id into d, org from events where id = p_event for update;
  if d is null then raise exception 'event' using errcode = 'P0002'; end if;
  if coalesce((d->'ev'->>'started')::boolean, false) then raise exception 'started' using errcode = 'P0001'; end if;
  t := d->'teams'->p_team;
  if t is null or t->>'ev' <> p_event then raise exception 'team' using errcode = 'P0001'; end if;
  if t->>'captain' <> me::text and not private.is_org_admin(org) then raise exception 'not your team' using errcode = '42501'; end if;
  select * into fa from free_agents where event_id = p_event and user_id = p_user and team_id is null;
  if not found then raise exception 'gone' using errcode = 'P0002'; end if;
  if fa.div_id <> t->>'div' then raise exception 'div' using errcode = 'P0001'; end if;
  if private.team_of(d, p_user::text) is not null then raise exception 'already' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(t->'players', '[]')) >= 20 then raise exception 'roster' using errcode = 'P0001'; end if;
  d := jsonb_set(d, array['teams', p_team, 'players'], coalesce(t->'players', '[]') || to_jsonb(p_user::text));
  select first, last, name into pr from profiles where id = p_user;
  d := jsonb_set(d, '{users}', coalesce(d->'users', '{}'), true);
  d := jsonb_set(d, array['users', p_user::text], jsonb_build_object('id', p_user::text, 'first', coalesce(pr.first, ''), 'last', coalesce(pr.last, ''), 'name', coalesce(pr.name, fa.name, '')), true);
  update events set data = d where id = p_event returning version into ver;
  update free_agents set team_id = p_team, recruited_at = now() where event_id = p_event and user_id = p_user;
  return jsonb_build_object('version', ver, 'phone', fa.phone);
end $$;

revoke all on function public.free_agent_phones(text) from public, anon;
grant execute on function public.free_agent_phones(text) to authenticated;
