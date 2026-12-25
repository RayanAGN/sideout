-- Sideout · 18.51 : joueurs seuls (un joueur s'inscrit seul à une catégorie et une équipe le recrute)
-- Déjà appliqué sur le projet TEST (mzdjfpcjynizpdoozyiu) le 9 décembre 2026 (migration free_agents). Pas encore sur le projet live :
-- à appliquer AVANT de publier la 18.51 ou plus sur sideoutvolley.ca, sinon l'inscription comme joueur seul échoue.
-- Pourquoi une table à part : le numéro de téléphone est obligatoire (le capitaine appelle le joueur) et privé. Il n'est jamais
-- écrit dans events.data, que tout visiteur peut lire. Lecture : le joueur lui-même, les organisateurs du tournoi, les capitaines
-- de la catégorie. Écriture : seulement par les trois fonctions ci-dessous (aucune écriture directe dans la table).
-- Vérifié le 9 déc. sur une copie jetable (transaction annulée) : numéro trop court refusé, le joueur voit sa ligne, un autre
-- compte n'en voit aucune, un inconnu ne peut pas recruter, écriture directe refusée par la sécurité de ligne.

create table public.free_agents (
  event_id text not null references public.events(id) on delete cascade,
  div_id text not null,
  user_id uuid not null,
  name text not null default '',
  phone text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.free_agents enable row level security;

create or replace function private.fa_captain(ev text, dv text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from events e, jsonb_each(coalesce(e.data->'teams', '{}')) t(k, v)
                 where e.id = ev and v->>'div' = dv and v->>'captain' = (select auth.uid())::text);
$$;

create policy "joueurs seuls visibles par eux, les organisateurs et les capitaines" on public.free_agents for select
  using (user_id = (select auth.uid())
         or private.is_org_admin((select e.org_id from events e where e.id = free_agents.event_id))
         or private.fa_captain(event_id, div_id));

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
    on conflict (event_id, user_id) do update set div_id = excluded.div_id, phone = excluded.phone, note = excluded.note, name = excluded.name;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.free_agent_leave(p_event text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'auth' using errcode = '28000'; end if;
  delete from free_agents where event_id = p_event and user_id = auth.uid();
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
  select * into fa from free_agents where event_id = p_event and user_id = p_user;
  if not found then raise exception 'gone' using errcode = 'P0002'; end if;
  if fa.div_id <> t->>'div' then raise exception 'div' using errcode = 'P0001'; end if;
  if private.team_of(d, p_user::text) is not null then raise exception 'already' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(t->'players', '[]')) >= 20 then raise exception 'roster' using errcode = 'P0001'; end if;
  d := jsonb_set(d, array['teams', p_team, 'players'], coalesce(t->'players', '[]') || to_jsonb(p_user::text));
  select first, last, name into pr from profiles where id = p_user;
  d := jsonb_set(d, '{users}', coalesce(d->'users', '{}'), true);
  d := jsonb_set(d, array['users', p_user::text], jsonb_build_object('id', p_user::text, 'first', coalesce(pr.first, ''), 'last', coalesce(pr.last, ''), 'name', coalesce(pr.name, fa.name, '')), true);
  update events set data = d where id = p_event returning version into ver;
  delete from free_agents where event_id = p_event and user_id = p_user;
  return jsonb_build_object('version', ver);
end $$;

revoke all on function public.free_agent_join(text, text, text, text), public.free_agent_leave(text), public.free_agent_recruit(text, uuid, text) from public, anon;
grant execute on function public.free_agent_join(text, text, text, text), public.free_agent_leave(text), public.free_agent_recruit(text, uuid, text) to authenticated;
revoke all on function private.fa_captain(text, text) from public, anon;
grant execute on function private.fa_captain(text, text) to authenticated;
grant select on public.free_agents to authenticated;
