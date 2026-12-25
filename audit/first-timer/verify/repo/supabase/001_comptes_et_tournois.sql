-- Sideout · étape 1 : comptes, organisations et tournois partagés
-- À coller UNE fois dans Supabase → SQL Editor → New query → Run.
-- Le script peut être relancé sans danger (il ne supprime aucune donnée).

-- 1. Profils des joueurs (nom affiché), liés aux comptes Supabase Auth
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  first text not null default '',
  last text not null default '',
  updated_at timestamptz not null default now()
);

-- 2. Organisations (clubs, ligues) et leurs administrateurs
create table if not exists public.orgs (
  id text primary key,
  name text not null check (char_length(name) between 1 and 120),
  email text,
  owner uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.org_admins (
  org_id text not null references public.orgs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (org_id, user_id)
);
create index if not exists org_admins_user_idx on public.org_admins(user_id);

-- 3. Tournois : un document par tournoi (réglages, divisions, équipes, horaire, pointages)
create table if not exists public.events (
  id text primary key,
  org_id text not null references public.orgs(id) on delete cascade,
  listed boolean not null default false,          -- visible sur l'accueil public
  data jsonb not null,                            -- le tournoi complet tel que l'app le connaît
  version bigint not null default 1,              -- monte à chaque enregistrement (évite d'écraser une version plus récente)
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
create index if not exists events_org_idx on public.events(org_id);
create index if not exists events_listed_idx on public.events(listed) where listed;

-- Qui est administrateur d'une organisation (utilisé par les règles ci-dessous)
create or replace function public.is_org_admin(org text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_admins where org_id = org and user_id = auth.uid());
$$;

-- Le créateur d'une organisation en devient administrateur automatiquement
create or replace function public.add_owner_as_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.org_admins(org_id, user_id) values (new.id, new.owner) on conflict do nothing;
  return new;
end $$;
drop trigger if exists orgs_owner_admin on public.orgs;
create trigger orgs_owner_admin after insert on public.orgs for each row execute function public.add_owner_as_admin();

-- Chaque enregistrement d'un tournoi : version + 1, date et auteur
create or replace function public.bump_event()
returns trigger language plpgsql as $$
begin
  new.version := coalesce(old.version, 0) + 1;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists events_bump on public.events;
create trigger events_bump before update on public.events for each row execute function public.bump_event();

-- 4. Sécurité (Row Level Security) : personne ne lit ni n'écrit sans une règle explicite
alter table public.profiles   enable row level security;
alter table public.orgs       enable row level security;
alter table public.org_admins enable row level security;
alter table public.events     enable row level security;

drop policy if exists "profils lisibles par les comptes" on public.profiles;
create policy "profils lisibles par les comptes" on public.profiles for select to authenticated using (true);
drop policy if exists "mon profil : créer" on public.profiles;
create policy "mon profil : créer" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "mon profil : modifier" on public.profiles;
create policy "mon profil : modifier" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "organisations visibles par tous" on public.orgs;
create policy "organisations visibles par tous" on public.orgs for select using (true);
drop policy if exists "créer mon organisation" on public.orgs;
create policy "créer mon organisation" on public.orgs for insert to authenticated with check (owner = auth.uid());
drop policy if exists "admins modifient l'organisation" on public.orgs;
create policy "admins modifient l'organisation" on public.orgs for update to authenticated using (public.is_org_admin(id)) with check (public.is_org_admin(id));

drop policy if exists "voir les admins de mes organisations" on public.org_admins;
create policy "voir les admins de mes organisations" on public.org_admins for select to authenticated using (user_id = auth.uid() or public.is_org_admin(org_id));
drop policy if exists "le propriétaire ajoute des admins" on public.org_admins;
create policy "le propriétaire ajoute des admins" on public.org_admins for insert to authenticated
  with check (exists (select 1 from public.orgs o where o.id = org_id and o.owner = auth.uid()));
drop policy if exists "le propriétaire retire des admins" on public.org_admins;
create policy "le propriétaire retire des admins" on public.org_admins for delete to authenticated
  using (exists (select 1 from public.orgs o where o.id = org_id and o.owner = auth.uid()) and user_id <> auth.uid());

drop policy if exists "tournois publiés visibles par tous" on public.events;
create policy "tournois publiés visibles par tous" on public.events for select using (listed or public.is_org_admin(org_id));
drop policy if exists "admins créent un tournoi" on public.events;
create policy "admins créent un tournoi" on public.events for insert to authenticated with check (public.is_org_admin(org_id));
drop policy if exists "admins modifient un tournoi" on public.events;
create policy "admins modifient un tournoi" on public.events for update to authenticated using (public.is_org_admin(org_id)) with check (public.is_org_admin(org_id));
drop policy if exists "admins suppriment un tournoi" on public.events;
create policy "admins suppriment un tournoi" on public.events for delete to authenticated using (public.is_org_admin(org_id));

-- 5. Temps réel : les téléphones reçoivent les changements de tournoi en direct
do $$ begin
  alter publication supabase_realtime add table public.events;
exception when duplicate_object then null; end $$;

-- 6. Vérification : doit afficher 4 tables avec RLS = true
select tablename, rowsecurity as rls from pg_tables
where schemaname = 'public' and tablename in ('profiles','orgs','org_admins','events') order by tablename;
