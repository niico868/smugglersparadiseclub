-- Smuggler's Paradise: one shared passcode for every member.
-- Run this once in the Supabase SQL editor, after 001_member_codes.sql.
--
-- How it works
--   * There is one passcode for the whole site. Only a scrambled (bcrypt) copy is stored,
--     so nobody reading the table can see the real passcode.
--   * Capital letters and spaces at the ends don't matter: "Smugpara" and "smugpara " both work.
--   * The website can only call check_site_passcode(), which answers yes or no.
--   * Change the passcode at any time (owner only, from the SQL editor):
--       select public.set_site_passcode('smugpara');
--   * Each good sign-in is counted on the row (sign_in_count, last_sign_in_at).
--
-- The old per-customer codes (public.member_codes) are left exactly as they are.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.site_passcode (
  id              smallint primary key default 1 check (id = 1),  -- only ever one row
  passcode_hash   text not null,
  updated_at      timestamptz not null default now(),
  sign_in_count   integer not null default 0,
  last_sign_in_at timestamptz
);

comment on table public.site_passcode is
  'The one shared site passcode (bcrypt hash only). Change it with select public.set_site_passcode(''new passcode'');';

-- Lock the table: Row Level Security on and no policies, so the public keys cannot read or write it.
alter table public.site_passcode enable row level security;
revoke all on table public.site_passcode from anon, authenticated;

-- Set or change the passcode. Owner only: run it from the SQL editor.
create or replace function public.set_site_passcode(p_new text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v text := lower(btrim(coalesce(p_new, '')));
begin
  if length(v) < 4 then
    raise exception 'Passcode must be at least 4 characters';
  end if;
  insert into public.site_passcode (id, passcode_hash, updated_at)
  values (1, extensions.crypt(v, extensions.gen_salt('bf', 10)), now())
  on conflict (id) do update
    set passcode_hash = excluded.passcode_hash,
        updated_at    = now();
  return 'Passcode updated';
end;
$$;

revoke all on function public.set_site_passcode(text) from public, anon, authenticated;

-- Check a passcode. Called by the Cloudflare Worker at /api/enter.
create or replace function public.check_site_passcode(p_code text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v text := lower(btrim(coalesce(p_code, '')));
  h text;
begin
  if length(v) < 1 or length(v) > 64 then
    return json_build_object('ok', false);
  end if;

  select passcode_hash into h from public.site_passcode where id = 1;
  if h is null or extensions.crypt(v, h) <> h then
    return json_build_object('ok', false);
  end if;

  update public.site_passcode
     set sign_in_count = sign_in_count + 1,
         last_sign_in_at = now()
   where id = 1;

  return json_build_object('ok', true);
end;
$$;

revoke all on function public.check_site_passcode(text) from public;
grant execute on function public.check_site_passcode(text) to anon, authenticated;
