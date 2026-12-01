-- CISPOLstore Manager : synchronisation entre appareils (Supabase)
-- À coller dans « SQL Editor » de votre projet Supabase, puis « Run ».
-- Les données sont chiffrées dans l'application avant l'envoi : le serveur ne stocke qu'un bloc illisible.

create table if not exists public.cispol_sync (
  ws         text primary key,
  token      text not null,
  version    bigint not null default 1,
  blob       text not null,
  updated_at timestamptz not null default now()
);

alter table public.cispol_sync enable row level security;
revoke all on public.cispol_sync from anon, authenticated;

create or replace function public.cispol_pull(p_ws text, p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare r public.cispol_sync;
begin
  select * into r from public.cispol_sync where ws = p_ws;
  if not found then return json_build_object('exists', false); end if;
  if r.token <> p_token then raise exception 'forbidden'; end if;
  return json_build_object('exists', true, 'version', r.version, 'blob', r.blob, 'updated_at', r.updated_at);
end $$;

create or replace function public.cispol_head(p_ws text, p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare r public.cispol_sync;
begin
  select * into r from public.cispol_sync where ws = p_ws;
  if not found then return json_build_object('exists', false); end if;
  if r.token <> p_token then raise exception 'forbidden'; end if;
  return json_build_object('exists', true, 'version', r.version);
end $$;

create or replace function public.cispol_push(p_ws text, p_token text, p_blob text, p_base bigint)
returns json language plpgsql security definer set search_path = public as $$
declare r public.cispol_sync;
begin
  select * into r from public.cispol_sync where ws = p_ws for update;
  if not found then
    insert into public.cispol_sync(ws, token, version, blob) values (p_ws, p_token, 1, p_blob);
    return json_build_object('ok', true, 'version', 1);
  end if;
  if r.token <> p_token then raise exception 'forbidden'; end if;
  if r.version <> p_base then return json_build_object('ok', false, 'version', r.version); end if;
  update public.cispol_sync set blob = p_blob, version = version + 1, updated_at = now() where ws = p_ws;
  return json_build_object('ok', true, 'version', r.version + 1);
end $$;

revoke all on function public.cispol_pull(text, text) from public;
revoke all on function public.cispol_head(text, text) from public;
revoke all on function public.cispol_push(text, text, text, bigint) from public;
grant execute on function public.cispol_pull(text, text) to anon, authenticated;
grant execute on function public.cispol_head(text, text) to anon, authenticated;
grant execute on function public.cispol_push(text, text, text, bigint) to anon, authenticated;

-- Changer la phrase secrète (v217) : remplace d'un coup la clé d'accès (token) et les données rechiffrées.
-- À exécuter une fois si votre projet a été créé avec une version plus ancienne de ce script ; le relancer ne casse rien.
create or replace function public.cispol_rekey(p_ws text, p_old_token text, p_new_token text, p_blob text, p_base bigint)
returns json language plpgsql security definer set search_path = public as $$
declare r public.cispol_sync;
begin
  select * into r from public.cispol_sync where ws = p_ws for update;
  if not found then raise exception 'forbidden'; end if;
  if r.token <> p_old_token then raise exception 'forbidden'; end if;
  if r.version <> p_base then return json_build_object('ok', false, 'version', r.version); end if;
  update public.cispol_sync set token = p_new_token, blob = p_blob, version = version + 1, updated_at = now() where ws = p_ws;
  return json_build_object('ok', true, 'version', r.version + 1);
end $$;

revoke all on function public.cispol_rekey(text, text, text, text, bigint) from public;
grant execute on function public.cispol_rekey(text, text, text, text, bigint) to anon, authenticated;
