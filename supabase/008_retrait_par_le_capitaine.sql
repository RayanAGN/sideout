-- Sideout · 18.78 : le capitaine peut retirer son équipe tant que les inscriptions sont ouvertes
-- Rayan, 10 déc. 2026 : « should a captain be able to cancel their team's registration before registration closes? » « Yeah. »
-- Le capitaine ne peut pas écrire events.data lui-même (seuls les organisateurs le peuvent) : cette fonction le fait pour lui.
--   * seulement le capitaine de l'équipe, inscriptions ouvertes, tournoi pas démarré ;
--   * pas si un horaire déjà fait nomme l'équipe (« schedule ») : l'organisateur la retire alors lui-même et régénère ;
--   * l'équipe quitte sa catégorie (équipes, liste d'attente, invitations) et sa fiche est supprimée, comme le fait l'envoi suivant
--     d'un organisateur (packEvent ne garde que les équipes des catégories) : ses joueurs peuvent s'inscrire de nouveau, même nom compris ;
--   * chaque place libre va à la prochaine équipe en attente (3 jours, 24 h la dernière semaine), comme inviteNext dans l'application ;
--   * les organisateurs du tournoi et les équipes invitées reçoivent une notification (cloche ; pas de push depuis la base).
-- Vérifié le 10 déc. sur le projet TEST dans des transactions annulées : un autre compte est refusé, le capitaine retire son équipe,
-- une équipe en attente est invitée et avisée.
-- Projet live : appliquer 006, 007 puis 008 avant de publier la 18.78 ou plus sur sideoutvolley.ca.

create or replace function public.withdraw_team(p_event text, p_team text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := auth.uid(); d jsonb; t jsonb; i int; dv jsonb; nextT text; win int; ver bigint; invited text[] := '{}';
  nowMs bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if me is null then raise exception 'auth' using errcode = '28000'; end if;
  select data into d from events where id = p_event for update;
  if d is null then raise exception 'event' using errcode = 'P0002'; end if;
  t := d->'teams'->p_team;
  if t is null or t->>'captain' is distinct from me::text then raise exception 'not your team' using errcode = '42501'; end if;
  if not coalesce((d->'ev'->>'regOpen')::boolean, false) or coalesce((d->'ev'->>'started')::boolean, false) then raise exception 'closed' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(d->'matches') = 'array' then d->'matches' else '[]' end) m
             where p_team in (m->>'home', m->>'away', m->>'ref')) then raise exception 'schedule' using errcode = 'P0001'; end if;
  select ord - 1, v into i, dv from jsonb_array_elements(d->'ev'->'divs') with ordinality a(v, ord) where v->>'id' = t->>'div';
  if dv is null then raise exception 'div' using errcode = 'P0001'; end if;
  -- expired invitations first, as sweepInvites does in the app: their teams go to the back of the waiting list
  dv := dv || jsonb_build_object('wait',
    coalesce((select jsonb_agg(x order by n) from jsonb_array_elements(case when jsonb_typeof(dv->'wait') = 'array' then dv->'wait' else '[]' end) with ordinality w(x, n)
              where not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(dv->'invites') = 'array' then dv->'invites' else '[]' end) v
                                where v->>'t' = x #>> '{}' and not (coalesce(v->>'until', '') ~ '^[0-9]+$' and (v->>'until')::bigint > nowMs))), '[]'::jsonb)
    || coalesce((select jsonb_agg(v->'t' order by n) from jsonb_array_elements(case when jsonb_typeof(dv->'invites') = 'array' then dv->'invites' else '[]' end) with ordinality iv(v, n)
              where not (coalesce(v->>'until', '') ~ '^[0-9]+$' and (v->>'until')::bigint > nowMs)
                and (case when jsonb_typeof(dv->'wait') = 'array' then dv->'wait' else '[]' end) ? (v->>'t')), '[]'::jsonb));
  dv := dv || jsonb_build_object(
    'teams', coalesce((select jsonb_agg(x) from jsonb_array_elements(case when jsonb_typeof(dv->'teams') = 'array' then dv->'teams' else '[]' end) x where x <> to_jsonb(p_team)), '[]'::jsonb),
    'wait', coalesce((select jsonb_agg(x) from jsonb_array_elements(case when jsonb_typeof(dv->'wait') = 'array' then dv->'wait' else '[]' end) x where x <> to_jsonb(p_team)), '[]'::jsonb),
    'invites', coalesce((select jsonb_agg(x) from jsonb_array_elements(case when jsonb_typeof(dv->'invites') = 'array' then dv->'invites' else '[]' end) x
                         where x->>'t' <> p_team and coalesce(x->>'until', '') ~ '^[0-9]+$' and (x->>'until')::bigint > nowMs), '[]'::jsonb));
  -- every open spot goes to the next waiting team not invited yet (inviteNext in js/tournament.js: 1 day in the last week, else 3)
  win := case when coalesce(d->'ev'->>'regEnd', '') ~ '^[0-9]+$' and (d->'ev'->>'regEnd')::bigint - nowMs < 7 * 86400000 then 1 else 3 end;
  loop
    exit when jsonb_array_length(dv->'teams') + jsonb_array_length(dv->'invites') >= coalesce((dv->>'max')::int, 9999);
    nextT := null;
    select x #>> '{}' into nextT from jsonb_array_elements(dv->'wait') with ordinality w(x, n)
      where not exists (select 1 from jsonb_array_elements(dv->'invites') v where v->>'t' = x #>> '{}') order by n limit 1;
    exit when nextT is null;
    dv := jsonb_set(dv, '{invites}', dv->'invites' || jsonb_build_object('t', nextT, 'until', nowMs + win * 86400000));
    invited := invited || nextT;
  end loop;
  d := jsonb_set(d, array['ev', 'divs', i::text], dv);
  d := d #- array['teams', p_team];
  update events set data = d where id = p_event returning version into ver;
  insert into notifications(user_id, event_id, k, a, go)
    select oa.user_id, p_event, '{0} withdrew from {1}.', jsonb_build_array(t->>'name', d->'ev'->>'name'), '#ev-' || p_event
    from events e join org_admins oa on oa.org_id = e.org_id where e.id = p_event and oa.user_id <> me;
  insert into notifications(user_id, event_id, k, a, go)
    select (d->'teams'->x->>'captain')::uuid, p_event,
      case when win > 1 then 'A spot opened in {0} · {1}. Take it within {2} days or it goes to the next team.' else 'A spot opened in {0} · {1}. Take it within 24 hours or it goes to the next team.' end,
      jsonb_build_array(d->'ev'->>'name', dv->>'name', win), '#ev-' || p_event
    from unnest(invited) x where (d->'teams'->x->>'captain') ~ '^[0-9a-f-]{36}$';
  return jsonb_build_object('version', ver, 'invited', to_jsonb(invited));
end $$;
revoke all on function public.withdraw_team(text, text) from public, anon;
grant execute on function public.withdraw_team(text, text) to authenticated;
