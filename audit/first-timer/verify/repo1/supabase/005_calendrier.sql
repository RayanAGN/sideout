-- Sideout · étape 3 : calendrier synchronisé (Google Agenda, Calendrier Apple, Outlook)
-- Appliqué sur les deux projets le 6 décembre 2026 (migration calendar_feed). Conservé ici pour l'historique.
-- Chaque joueur a un lien secret. Son calendrier s'y abonne et relit le lien de lui-même : les matchs suivent l'horaire.
-- Fonction Edge : supabase/functions/cal/index.ts (verify_jwt désactivé : le jeton du lien est la seule clé, les calendriers n'ont pas de compte).

-- 1. Un jeton par joueur, dans le schéma privé (jamais exposé par l'API)
create table if not exists private.cal_feeds (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
alter table private.cal_feeds enable row level security;

-- 2. Le joueur connecté obtient son jeton (créé au premier appel ; p_reset en crée un nouveau et coupe l'ancien lien)
create or replace function public.cal_token(p_reset boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid()); t text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_reset then delete from private.cal_feeds where user_id = uid; end if;
  insert into private.cal_feeds(user_id) values (uid) on conflict (user_id) do nothing;
  select token into t from private.cal_feeds where user_id = uid;
  return t;
end $$;
revoke all on function public.cal_token(boolean) from public, anon;
grant execute on function public.cal_token(boolean) to authenticated;

-- 3. Serveur seulement : les matchs et arbitrages du joueur de ce jeton, dans les tournois commencés (null si le jeton est inconnu)
create or replace function public.srv_cal_feed(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  with u as (select user_id::text as uid from private.cal_feeds where token = p_token)
  select case when not exists (select 1 from u) then null else jsonb_build_object(
    'matches', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', m->>'id', 'start', (m->>'start')::bigint,
          'min', coalesce((m->>'dur')::numeric, (e.data->'ev'->>'slot')::numeric, 30),
          'court', m->>'court', 'stage', m->>'stage', 'pool', m->>'pool',
          'home', e.data->'teams'->(m->>'home')->>'name', 'away', e.data->'teams'->(m->>'away')->>'name',
          'ref', e.data->'teams'->(m->>'ref')->>'name',
          'reffing', coalesce(e.data->'teams'->(m->>'ref')->'players' ? u.uid, false)
            and not coalesce(e.data->'teams'->(m->>'home')->'players' ? u.uid, false)
            and not coalesce(e.data->'teams'->(m->>'away')->'players' ? u.uid, false),
          'event', e.data->'ev'->>'name', 'venue', e.data->'ev'->>'venue', 'city', e.data->'ev'->>'city', 'address', e.data->'ev'->>'address')
        order by (m->>'start')::bigint)
      from public.events e, u, jsonb_array_elements(coalesce(e.data->'matches', '[]')) m
      where coalesce((e.data->'ev'->>'started')::boolean, false)
        and m->>'start' is not null
        and (m->>'start')::bigint > (extract(epoch from now() - interval '60 days') * 1000)::bigint
        and (coalesce(e.data->'teams'->(m->>'home')->'players' ? u.uid, false)
          or coalesce(e.data->'teams'->(m->>'away')->'players' ? u.uid, false)
          or coalesce(e.data->'teams'->(m->>'ref')->'players' ? u.uid, false))
    ), '[]')) end;
$$;
revoke all on function public.srv_cal_feed(text) from public, anon, authenticated;
grant execute on function public.srv_cal_feed(text) to service_role;
