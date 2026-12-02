-- Sideout · étape 1b : les fonctions internes passent dans un schéma privé (non exposé par l'API)
-- Déjà appliqué sur le projet le 2 décembre 2026. Conservé ici pour l'historique.
create schema if not exists private;
grant usage on schema private to anon, authenticated;

create or replace function private.is_org_admin(org text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_admins where org_id = org and user_id = (select auth.uid()));
$$;
revoke all on function private.is_org_admin(text) from public;
grant execute on function private.is_org_admin(text) to anon, authenticated;

create or replace function private.add_owner_as_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.org_admins(org_id, user_id) values (new.id, new.owner) on conflict do nothing;
  return new;
end $$;
revoke all on function private.add_owner_as_admin() from public, anon, authenticated;

drop trigger if exists orgs_owner_admin on public.orgs;
create trigger orgs_owner_admin after insert on public.orgs for each row execute function private.add_owner_as_admin();

drop policy if exists "admins modifient l'organisation" on public.orgs;
create policy "admins modifient l'organisation" on public.orgs for update to authenticated using (private.is_org_admin(id)) with check (private.is_org_admin(id));
drop policy if exists "voir les admins de mes organisations" on public.org_admins;
create policy "voir les admins de mes organisations" on public.org_admins for select to authenticated using (user_id = (select auth.uid()) or private.is_org_admin(org_id));
drop policy if exists "tournois publiés visibles par tous" on public.events;
create policy "tournois publiés visibles par tous" on public.events for select using (listed or private.is_org_admin(org_id));
drop policy if exists "admins créent un tournoi" on public.events;
create policy "admins créent un tournoi" on public.events for insert to authenticated with check (private.is_org_admin(org_id));
drop policy if exists "admins modifient un tournoi" on public.events;
create policy "admins modifient un tournoi" on public.events for update to authenticated using (private.is_org_admin(org_id)) with check (private.is_org_admin(org_id));
drop policy if exists "admins suppriment un tournoi" on public.events;
create policy "admins suppriment un tournoi" on public.events for delete to authenticated using (private.is_org_admin(org_id));

drop function if exists public.is_org_admin(text);
drop function if exists public.add_owner_as_admin();
revoke execute on function public.bump_event() from public, anon, authenticated;
