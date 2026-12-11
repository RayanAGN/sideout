-- Sideout · 18.78 : le capitaine peut retirer son équipe tant que les inscriptions sont ouvertes
-- Rayan, 10 déc. 2026 : « should a captain be able to cancel their team's registration before registration closes? » « Yeah. »
-- Puis : « send an email and automatically accept the next team on the waiting list. No one needs to text anyone. »
-- Le capitaine ne peut pas écrire events.data lui-même (seuls les organisateurs le peuvent). La fonction Edge « notify »
-- (op "withdraw") vérifie son jeton, appelle srv_withdraw_team en son nom, puis envoie les notifications (cloche + push)
-- et le courriel au capitaine de l'équipe qui prend la place. srv_withdraw_team n'est ouverte qu'au service (service_role).
--   * seulement le capitaine de l'équipe, inscriptions ouvertes, tournoi pas démarré ;
--   * pas si un horaire déjà fait nomme l'équipe (« schedule ») : l'organisateur la retire alors lui-même et régénère ;
--   * l'équipe quitte sa catégorie et sa fiche est supprimée, comme le fait l'envoi suivant d'un organisateur (packEvent ne
--     garde que les équipes des catégories) : ses joueurs peuvent s'inscrire de nouveau, même nom compris ;
--   * chaque place libre va aussitôt à la première équipe en attente (promoteNext dans l'application) ;
--   * rend de quoi aviser : les organisateurs (avec le montant payé, à rembourser) et les capitaines des équipes entrées.
-- Vérifié le 10 déc. sur le projet TEST dans des transactions annulées.
-- Projet live : appliquer 006, 007 puis 008, et publier la fonction notify, avant la 18.78 ou plus sur sideoutvolley.ca.

drop function if exists public.withdraw_team(text, text);   -- première forme (18.78 en essai), remplacée par la fonction de service

create or replace function public.srv_withdraw_team(p_user uuid, p_event text, p_team text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d jsonb; t jsonb; i int; dv jsonb; nextT text; ver bigint; promoted jsonb := '[]'; admins jsonb;
begin
  if p_user is null then raise exception 'auth' using errcode = '28000'; end if;
  select data into d from events where id = p_event for update;
  if d is null then raise exception 'event' using errcode = 'P0002'; end if;
  t := d->'teams'->p_team;
  if t is null or t->>'captain' is distinct from p_user::text then raise exception 'not your team' using errcode = '42501'; end if;
  if not coalesce((d->'ev'->>'regOpen')::boolean, false) or coalesce((d->'ev'->>'started')::boolean, false) then raise exception 'closed' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(d->'matches') = 'array' then d->'matches' else '[]' end) m
             where p_team in (m->>'home', m->>'away', m->>'ref')) then raise exception 'schedule' using errcode = 'P0001'; end if;
  select ord - 1, v into i, dv from jsonb_array_elements(d->'ev'->'divs') with ordinality a(v, ord) where v->>'id' = t->>'div';
  if dv is null then raise exception 'div' using errcode = 'P0001'; end if;
  dv := (dv - 'invites') || jsonb_build_object(
    'teams', coalesce((select jsonb_agg(x) from jsonb_array_elements(case when jsonb_typeof(dv->'teams') = 'array' then dv->'teams' else '[]' end) x where x <> to_jsonb(p_team)), '[]'::jsonb),
    'wait', coalesce((select jsonb_agg(x order by n) from jsonb_array_elements(case when jsonb_typeof(dv->'wait') = 'array' then dv->'wait' else '[]' end) with ordinality w(x, n) where x <> to_jsonb(p_team)), '[]'::jsonb));
  -- every open spot goes at once to the first waiting team (promoteNext in js/tournament.js)
  while jsonb_array_length(dv->'teams') < coalesce((dv->>'max')::int, 9999) and jsonb_array_length(dv->'wait') > 0 loop
    nextT := dv->'wait'->>0; dv := jsonb_set(dv, '{wait}', (dv->'wait') - 0);
    continue when d->'teams'->nextT is null;   -- a waiting id with no card is dropped, never seated
    dv := jsonb_set(dv, '{teams}', (dv->'teams') || to_jsonb(nextT));
    promoted := promoted || jsonb_build_object('team', nextT, 'name', d->'teams'->nextT->>'name', 'captain', d->'teams'->nextT->>'captain');
  end loop;
  d := jsonb_set(d, array['ev', 'divs', i::text], dv);
  d := d #- array['teams', p_team];
  update events set data = d where id = p_event returning version into ver;
  select coalesce(jsonb_agg(oa.user_id), '[]') into admins from events e join org_admins oa on oa.org_id = e.org_id where e.id = p_event and oa.user_id <> p_user;
  return jsonb_build_object('version', ver, 'ev', d->'ev'->>'name', 'div', dv->>'name', 'team', t->>'name', 'admins', admins, 'promoted', promoted,
    'paid', case when coalesce(t->>'paid', '') = 'true' and coalesce(dv->>'price', '') ~ '^[0-9]+(\.[0-9]+)?$' and (dv->>'price')::numeric > 0 then (dv->>'price')::numeric else 0 end);
end $$;
revoke all on function public.srv_withdraw_team(uuid, text, text) from public, anon, authenticated;
grant execute on function public.srv_withdraw_team(uuid, text, text) to service_role;
