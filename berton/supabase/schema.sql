-- Berton : schéma Supabase de la salle de conférence (PostgreSQL + Row Level Security + Realtime).
-- Ajoute uniquement des objets `berton_*` : aucune table existante du projet (ESENGO, tontines…) n'est lue ni modifiée.
-- Rejouable sans danger. Comptes : ceux du projet (numéro de téléphone + mot de passe).
--
-- Un « espace » (parlement, famille, entreprise) a des membres. Rôles : admin = modérateur (crée les conférences,
-- donne la parole, accepte les membres) ; membre approuvé = participe ; demandeur = ne voit rien tant qu'il n'est pas approuvé.
-- Toutes les écritures sensibles passent par des fonctions : le client ne peut pas se donner la parole lui-même.

create table if not exists public.berton_spaces (
  id         uuid primary key default gen_random_uuid(),
  brand      text not null default 'kisaala' check (brand in ('kisaala', 'bosenga', 'construction')),
  name       text not null check (char_length(name) between 1 and 60),
  code       text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.berton_members (
  space_id   uuid not null references public.berton_spaces(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  role       text not null default 'member' check (role in ('admin', 'member')),
  approved   boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

-- Conférence : `room` est le nom de la salle côté serveur d'appel (LiveKit).
create table if not exists public.berton_conferences (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.berton_spaces(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 100),
  room       text not null unique default 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 16),
  status     text not null default 'planned' check (status in ('planned', 'live', 'ended')),
  planned_at timestamptz,
  started_at timestamptz,
  ended_at   timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists berton_conferences_space on public.berton_conferences (space_id, created_at desc);

-- File de parole ET journal des interventions (qui, de quand à quand) : sert plus tard au compte rendu PDF.
create table if not exists public.berton_floor (
  id            uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.berton_conferences(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null,
  status        text not null default 'queued' check (status in ('queued', 'speaking', 'done', 'declined')),
  requested_at  timestamptz not null default now(),
  started_at    timestamptz,
  ended_at      timestamptz
);
create index if not exists berton_floor_conf on public.berton_floor (conference_id, requested_at);
-- Une seule personne parle à la fois ; une seule demande en attente par personne.
create unique index if not exists berton_floor_one_speaker on public.berton_floor (conference_id) where status = 'speaking';
create unique index if not exists berton_floor_one_queued on public.berton_floor (conference_id, user_id) where status = 'queued';

-- ---------- Aides (security definer : évitent la récursion des règles) ----------
create or replace function public.berton_is_member(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.berton_members m where m.space_id = sid and m.user_id = auth.uid() and m.approved);
$$;
create or replace function public.berton_is_admin(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.berton_members m where m.space_id = sid and m.user_id = auth.uid() and m.approved and m.role = 'admin');
$$;
create or replace function public.berton_conf_space(cid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select space_id from public.berton_conferences where id = cid;
$$;
revoke execute on function public.berton_is_member(uuid), public.berton_is_admin(uuid), public.berton_conf_space(uuid) from public, anon;
grant execute on function public.berton_is_member(uuid), public.berton_is_admin(uuid), public.berton_conf_space(uuid) to authenticated;

-- ---------- Espaces et membres ----------
create or replace function public.berton_create_space(p_brand text, p_name text, p_user_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into public.berton_spaces (brand, name, created_by) values (p_brand, p_name, auth.uid()) returning id into sid;
  insert into public.berton_members (space_id, user_id, name, role, approved) values (sid, auth.uid(), p_user_name, 'admin', true);
  return sid;
end $$;

create or replace function public.berton_join(p_code text, p_user_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select id into sid from public.berton_spaces where code = lower(trim(p_code));
  if sid is null then raise exception 'bad_code'; end if;
  insert into public.berton_members (space_id, user_id, name, role, approved) values (sid, auth.uid(), p_user_name, 'member', false)
    on conflict (space_id, user_id) do nothing;
  return sid;
end $$;

create or replace function public.berton_decide(p_space uuid, p_user uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.berton_is_admin(p_space) then raise exception 'not_admin'; end if;
  if p_user = auth.uid() then raise exception 'self'; end if;
  if p_ok then update public.berton_members set approved = true where space_id = p_space and user_id = p_user;
  else delete from public.berton_members where space_id = p_space and user_id = p_user; end if;
end $$;

-- ---------- Conférence : cycle de vie (modérateur) ----------
create or replace function public.berton_create_conference(p_space uuid, p_title text, p_planned timestamptz) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if not public.berton_is_admin(p_space) then raise exception 'not_admin'; end if;
  insert into public.berton_conferences (space_id, title, planned_at, created_by) values (p_space, p_title, p_planned, auth.uid()) returning id into cid;
  return cid;
end $$;

create or replace function public.berton_set_conference(p_conf uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.berton_is_admin(public.berton_conf_space(p_conf)) then raise exception 'not_admin'; end if;
  if p_status = 'live' then
    update public.berton_conferences set status = 'live', started_at = coalesce(started_at, now()) where id = p_conf and status <> 'ended';
  elsif p_status = 'ended' then
    update public.berton_conferences set status = 'ended', ended_at = now() where id = p_conf and status <> 'ended';
    update public.berton_floor set status = 'done', ended_at = now() where conference_id = p_conf and status = 'speaking';
    update public.berton_floor set status = 'declined' where conference_id = p_conf and status = 'queued';
  else raise exception 'bad_status'; end if;
end $$;

-- ---------- File de parole ----------
-- Un participant lève la main.
create or replace function public.berton_ask_floor(p_conf uuid) returns void
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if not public.berton_is_member(public.berton_conf_space(p_conf)) then raise exception 'not_member'; end if;
  if not exists (select 1 from public.berton_conferences where id = p_conf and status = 'live') then raise exception 'not_live'; end if;
  select name into who from public.berton_members where space_id = public.berton_conf_space(p_conf) and user_id = auth.uid();
  insert into public.berton_floor (conference_id, user_id, name) values (p_conf, auth.uid(), who) on conflict do nothing;
end $$;

-- Un participant baisse la main.
create or replace function public.berton_withdraw(p_conf uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.berton_floor where conference_id = p_conf and user_id = auth.uid() and status = 'queued';
end $$;

-- Le modérateur donne la parole (la personne en cours est terminée) ou la reprend (p_user null).
create or replace function public.berton_give_floor(p_conf uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.berton_is_admin(public.berton_conf_space(p_conf)) then raise exception 'not_admin'; end if;
  if not exists (select 1 from public.berton_conferences where id = p_conf and status = 'live') then raise exception 'not_live'; end if;
  update public.berton_floor set status = 'done', ended_at = now() where conference_id = p_conf and status = 'speaking';
  if p_user is not null then
    update public.berton_floor set status = 'speaking', started_at = now()
      where id = (select id from public.berton_floor where conference_id = p_conf and user_id = p_user and status = 'queued' order by requested_at limit 1);
    if not found then raise exception 'not_in_queue'; end if;
  end if;
end $$;

-- Le modérateur refuse une demande.
create or replace function public.berton_decline_floor(p_conf uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.berton_is_admin(public.berton_conf_space(p_conf)) then raise exception 'not_admin'; end if;
  update public.berton_floor set status = 'declined' where conference_id = p_conf and user_id = p_user and status = 'queued';
end $$;

-- Qui a le droit de publier sa voix ? Sert au futur générateur de jeton d'appel (fonction serveur).
create or replace function public.berton_can_speak(p_conf uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.berton_is_admin(public.berton_conf_space(p_conf))
      or exists (select 1 from public.berton_floor where conference_id = p_conf and user_id = auth.uid() and status = 'speaking');
$$;

revoke execute on function
  public.berton_create_space(text, text, text), public.berton_join(text, text), public.berton_decide(uuid, uuid, boolean),
  public.berton_create_conference(uuid, text, timestamptz), public.berton_set_conference(uuid, text),
  public.berton_ask_floor(uuid), public.berton_withdraw(uuid), public.berton_give_floor(uuid, uuid),
  public.berton_decline_floor(uuid, uuid), public.berton_can_speak(uuid)
  from public, anon;
grant execute on function
  public.berton_create_space(text, text, text), public.berton_join(text, text), public.berton_decide(uuid, uuid, boolean),
  public.berton_create_conference(uuid, text, timestamptz), public.berton_set_conference(uuid, text),
  public.berton_ask_floor(uuid), public.berton_withdraw(uuid), public.berton_give_floor(uuid, uuid),
  public.berton_decline_floor(uuid, uuid), public.berton_can_speak(uuid)
  to authenticated;

-- ---------- Row Level Security : lecture seulement, toute écriture passe par les fonctions ----------
alter table public.berton_spaces      enable row level security;
alter table public.berton_members     enable row level security;
alter table public.berton_conferences enable row level security;
alter table public.berton_floor       enable row level security;

drop policy if exists berton_spaces_read on public.berton_spaces;
create policy berton_spaces_read on public.berton_spaces for select to authenticated using (public.berton_is_member(id));
drop policy if exists berton_members_read on public.berton_members;
create policy berton_members_read on public.berton_members for select to authenticated using (user_id = auth.uid() or public.berton_is_member(space_id));
drop policy if exists berton_conferences_read on public.berton_conferences;
create policy berton_conferences_read on public.berton_conferences for select to authenticated using (public.berton_is_member(space_id));
drop policy if exists berton_floor_read on public.berton_floor;
create policy berton_floor_read on public.berton_floor for select to authenticated using (public.berton_is_member(public.berton_conf_space(conference_id)));

revoke all on public.berton_spaces, public.berton_members, public.berton_conferences, public.berton_floor from anon, authenticated;
grant select on public.berton_spaces, public.berton_members, public.berton_conferences, public.berton_floor to authenticated;

-- ---------- Temps réel ----------
alter table public.berton_conferences replica identity full;
alter table public.berton_floor       replica identity full;
alter table public.berton_members     replica identity full;
do $$ declare t text; begin
  foreach t in array array['berton_conferences', 'berton_floor', 'berton_members'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- L'orateur rend lui-même la parole.
create or replace function public.berton_release_floor(p_conf uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.berton_floor set status = 'done', ended_at = now()
    where conference_id = p_conf and user_id = auth.uid() and status = 'speaking';
end $$;
revoke all on function public.berton_release_floor(uuid) from public, anon;
grant execute on function public.berton_release_floor(uuid) to authenticated;
