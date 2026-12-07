-- ESENGO : schéma Supabase du registre partagé (PostgreSQL + Row Level Security + Realtime).
-- Ajoute uniquement des objets `esengo_*` : aucune table existante du projet n'est lue ni modifiée.
-- Rejouable sans danger. Comptes : ceux du projet (numéro de téléphone + mot de passe).
--
-- Rôles : admin = crée le registre, valide les demandes, retire des membres ;
--         membre approuvé = lit et modifie tout le registre ; demandeur = ne voit rien tant qu'il n'est pas approuvé.
-- Un « côté » (esengo / cispolstore) est attaché à chaque membre : il sert d'auteur dans le journal.

create table if not exists public.esengo_registres (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  code       text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.esengo_members (
  registre_id uuid not null references public.esengo_registres(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  side        text not null default '' check (side in ('', 'esengo', 'cispolstore')),
  role        text not null default 'member' check (role in ('admin', 'member')),
  approved    boolean not null default false,
  created_at  timestamptz not null default now(),
  primary key (registre_id, user_id)
);

-- Une ligne par élément du registre : kind = dos (dossier) / pro (prospect) / sav / jou (journal) / rel (relevé) / P (réglages).
create table if not exists public.esengo_items (
  registre_id uuid not null references public.esengo_registres(id) on delete cascade,
  kind        text not null check (kind in ('dos', 'pro', 'sav', 'jou', 'rel', 'P')),
  id          text not null check (char_length(id) between 1 and 80),
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid() references auth.users(id) on delete set null,
  primary key (registre_id, kind, id)
);
create index if not exists esengo_items_updated on public.esengo_items (registre_id, updated_at desc);

-- ---------- Aides (security definer : évitent la récursion des règles) ----------
create or replace function public.esengo_is_member(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.esengo_members m where m.registre_id = rid and m.user_id = auth.uid() and m.approved);
$$;
create or replace function public.esengo_is_admin(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.esengo_members m where m.registre_id = rid and m.user_id = auth.uid() and m.approved and m.role = 'admin');
$$;
revoke execute on function public.esengo_is_member(uuid), public.esengo_is_admin(uuid) from public, anon;
grant execute on function public.esengo_is_member(uuid), public.esengo_is_admin(uuid) to authenticated;

-- Création d'un registre : le créateur devient admin approuvé.
create or replace function public.esengo_create(p_name text, p_side text, p_user_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into public.esengo_registres (name, created_by) values (p_name, auth.uid()) returning id into rid;
  insert into public.esengo_members (registre_id, user_id, name, side, role, approved) values (rid, auth.uid(), p_user_name, coalesce(p_side, ''), 'admin', true);
  return rid;
end $$;

-- Demande d'accès par code d'invitation : reste en attente jusqu'à la validation d'un admin.
create or replace function public.esengo_join(p_code text, p_side text, p_user_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select id into rid from public.esengo_registres where code = lower(trim(p_code));
  if rid is null then raise exception 'bad_code'; end if;
  insert into public.esengo_members (registre_id, user_id, name, side, role, approved)
    values (rid, auth.uid(), p_user_name, coalesce(p_side, ''), 'member', false)
    on conflict (registre_id, user_id) do nothing;
  return rid;
end $$;

-- L'admin accepte (ok = true) ou refuse / retire (ok = false) un membre.
create or replace function public.esengo_decide(p_registre uuid, p_user uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.esengo_is_admin(p_registre) then raise exception 'not_admin'; end if;
  if p_user = auth.uid() then raise exception 'self'; end if;
  if p_ok then update public.esengo_members set approved = true where registre_id = p_registre and user_id = p_user;
  else delete from public.esengo_members where registre_id = p_registre and user_id = p_user; end if;
end $$;

revoke execute on function public.esengo_create(text, text, text), public.esengo_join(text, text, text), public.esengo_decide(uuid, uuid, boolean) from public, anon;
grant execute on function public.esengo_create(text, text, text), public.esengo_join(text, text, text), public.esengo_decide(uuid, uuid, boolean) to authenticated;

-- ---------- Row Level Security ----------
alter table public.esengo_registres enable row level security;
alter table public.esengo_members   enable row level security;
alter table public.esengo_items     enable row level security;

drop policy if exists esengo_registres_read on public.esengo_registres;
create policy esengo_registres_read on public.esengo_registres for select to authenticated using (public.esengo_is_member(id));
drop policy if exists esengo_registres_update on public.esengo_registres;
create policy esengo_registres_update on public.esengo_registres for update to authenticated using (public.esengo_is_admin(id)) with check (public.esengo_is_admin(id));

-- Un membre lit l'équipe de son registre ; chacun voit sa propre ligne (même en attente) ; l'admin voit les demandes.
drop policy if exists esengo_members_read on public.esengo_members;
create policy esengo_members_read on public.esengo_members for select to authenticated
  using (user_id = auth.uid() or public.esengo_is_member(registre_id));

drop policy if exists esengo_items_read on public.esengo_items;
create policy esengo_items_read on public.esengo_items for select to authenticated using (public.esengo_is_member(registre_id));
drop policy if exists esengo_items_insert on public.esengo_items;
create policy esengo_items_insert on public.esengo_items for insert to authenticated with check (public.esengo_is_member(registre_id));
drop policy if exists esengo_items_update on public.esengo_items;
create policy esengo_items_update on public.esengo_items for update to authenticated using (public.esengo_is_member(registre_id)) with check (public.esengo_is_member(registre_id));
drop policy if exists esengo_items_delete on public.esengo_items;
create policy esengo_items_delete on public.esengo_items for delete to authenticated using (public.esengo_is_member(registre_id));

-- L'auteur et l'heure sont posés par le serveur, jamais par le client.
create or replace function public.esengo_stamp() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
drop trigger if exists esengo_items_stamp on public.esengo_items;
create trigger esengo_items_stamp before insert or update on public.esengo_items for each row execute function public.esengo_stamp();

-- Le journal ne se modifie ni ne se supprime depuis l'application (comme dans le registre local : seulement ajouté).
drop policy if exists esengo_items_update on public.esengo_items;
create policy esengo_items_update on public.esengo_items for update to authenticated
  using (public.esengo_is_member(registre_id) and kind <> 'jou') with check (public.esengo_is_member(registre_id) and kind <> 'jou');
drop policy if exists esengo_items_delete on public.esengo_items;
create policy esengo_items_delete on public.esengo_items for delete to authenticated
  using (public.esengo_is_member(registre_id) and kind <> 'jou');

-- ---------- Droits et temps réel ----------
revoke all on public.esengo_registres, public.esengo_members, public.esengo_items from anon;
grant select, update on public.esengo_registres to authenticated;
grant select on public.esengo_members to authenticated;
grant select, insert, update, delete on public.esengo_items to authenticated;

alter table public.esengo_items replica identity full;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'esengo_items') then
    alter publication supabase_realtime add table public.esengo_items;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'esengo_members') then
    alter publication supabase_realtime add table public.esengo_members;
  end if;
end $$;
