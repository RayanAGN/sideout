-- 009 · Admin de la plateforme (Rayan, 11 déc. 2026: « un type de compte admin qui me permet de delete des tournois et tout
-- modifier comme je veux », « bien vérifier la sécurité pour que personne d'autre aie accès à ce role »).
-- The list of platform admins is a table that no app account can read or write: it is in the private schema (not served by the
-- API), row level security is on with no policy, and every grant is removed. A row is only added by SQL in the Supabase dashboard
-- (or by the lead's SQL tool), never from the app: no policy, grant or function writes it. Insert by the account's user_id copied from
-- auth.users after checking its email is confirmed, with a note saying who asked and when. A platform admin counts as an admin of every organization: private.is_org_admin
-- is what every policy and function already asks, so the events rules (read, create, edit, delete) follow without new policies.
create table if not exists private.super_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  note text not null default ''
);
alter table private.super_admins add column if not exists note text not null default '';
alter table private.super_admins enable row level security;
revoke all on private.super_admins from public, anon, authenticated;

create or replace function private.is_super() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from private.super_admins where user_id = (select auth.uid()));
$$;
revoke all on function private.is_super() from public, anon, authenticated;   /* called only by the two definer functions below */

create or replace function private.is_org_admin(org text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.org_admins where org_id = org and user_id = (select auth.uid())) or private.is_super();
$$;

-- the app asks only « am I one? », to show the organizer tools on every tournament; the server rules above decide
create or replace function public.am_super() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$ select private.is_super(); $$;
revoke all on function public.am_super() from public, anon;
grant execute on function public.am_super() to authenticated;

-- notifications sent by a platform admin from any tournament are accepted (the notify function checks this list). Before 009:
--   'admins', coalesce((select jsonb_agg(a.user_id) from org_admins a where a.org_id = e.org_id), '[]'),
create or replace function public.srv_event_people(p_event text)
 returns jsonb language sql stable security definer set search_path = public, pg_temp as $function$
  select jsonb_build_object(
    'name', e.data->'ev'->>'name',
    'admins', coalesce((select jsonb_agg(distinct u) from (select a.user_id u from org_admins a where a.org_id = e.org_id
                                                          union select s.user_id from private.super_admins s) x), '[]'),
    'players', coalesce((select jsonb_agg(distinct p) from jsonb_each(coalesce(e.data->'teams', '{}')) t(k, v), jsonb_array_elements_text(v->'players') p), '[]'))
  from events e where e.id = p_event;
$function$;
