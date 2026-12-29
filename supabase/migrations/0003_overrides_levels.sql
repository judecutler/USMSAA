-- Who can apply: any of 9, 10, 11, 12, college, grad.
alter table scholarships add column levels text[] not null default '{}' check (levels <@ array['9','10','11','12','college','grad']);

-- Override codes: how a moderator lets in someone the normal checks keep turning away.
-- One use, 14 days, only the hash is kept, and we record who issued it, why, and who used it.
-- A code never lifts the 13-and-over rule. It can let someone re-enter a mistyped birth month.
alter type verify_method add value 'override';
create table override_codes (
  code_hash text primary key, reason text not null check (length(reason) between 3 and 300), reset_birth boolean not null default false,
  created_by uuid not null references auth.users, created_at timestamptz not null default now(), expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references profiles on delete set null, used_at timestamptz
);
create table override_tries (profile_id uuid not null references profiles on delete cascade, at timestamptz not null default now());
alter table override_codes enable row level security;
alter table override_tries enable row level security;
create policy moderators on override_codes for select using (is_moderator());
revoke all on override_codes, override_tries from anon, authenticated;
grant select on override_codes to authenticated;

create function override_hash(c text) returns text language sql immutable set search_path = public as
  $$ select encode(sha256(convert_to(upper(regexp_replace(coalesce(c, ''), '[^0-9a-zA-Z]', '', 'g')), 'UTF8')), 'hex') $$;

create function make_override(why text, birth boolean default false) returns text language plpgsql security definer set search_path = public as $$
declare raw text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
begin
  if not is_moderator() then raise exception 'moderators only'; end if;
  insert into override_codes (code_hash, reason, reset_birth, created_by) values (override_hash(raw), why, birth, auth.uid());
  return substr(raw, 1, 4) || '-' || substr(raw, 5, 4) || '-' || substr(raw, 9, 4);  -- shown once, never stored
end $$;

create function use_override(uid uuid, c text) returns boolean language plpgsql security definer set search_path = public as $$
declare o override_codes;
begin
  update override_codes set used_by = uid, used_at = now() where code_hash = override_hash(c) and used_at is null and expires_at > now() returning * into o;
  if o.code_hash is null then return false; end if;
  update profiles set verified = 'verified', verified_by = 'override', adult_on = case when o.reset_birth then null else adult_on end where id = uid;
  delete from email_codes where profile_id = uid;
  return true;
end $$;
-- Returns false instead of raising, so that a wrong guess is still counted.
create function redeem_override(c text) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (select count(*) from override_tries where profile_id = auth.uid() and at > now() - interval '1 day') >= 10 then raise exception 'Too many tries today. Ask a moderator for help.'; end if;
  insert into override_tries (profile_id) values (auth.uid());
  return use_override(auth.uid(), c);
end $$;
revoke execute on function override_hash(text), make_override(text, boolean), use_override(uuid, text), redeem_override(text) from public, anon, authenticated;
grant execute on function make_override(text, boolean), redeem_override(text) to authenticated;

-- Same guard as before, plus one exception: a code this person used in this very transaction.
create or replace function guard_profile() returns trigger language plpgsql security definer set search_path = public as $$
declare o boolean; birth boolean;
begin
  if auth.uid() is not null and not is_moderator() then
    if tg_op = 'INSERT' then new.verified := 'unverified'; new.verified_by := null;
    else
      select true, reset_birth into o, birth from override_codes where used_by = old.id and used_at = now() limit 1;
      if o is null then
        if not (pg_trigger_depth() > 1 and old.verified = 'unverified' and new.verified = 'pending') then new.verified := old.verified; end if;
        new.verified_by := old.verified_by;
      end if;
      new.slug := old.slug; new.id := old.id;
      if old.adult_on is not null and birth is not true then new.adult_on := old.adult_on; end if;
    end if;
  end if;
  if new.adult_on is null or new.adult_on > current_date then new.visibility := 'private'; end if;
  return new;
end $$;

-- A code typed on the join form travels with the sign-up. A bad one is ignored, so it can never stop anyone joining.
create function new_user_override() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_user_meta_data->>'override', '') <> '' then perform use_override(new.id, new.raw_user_meta_data->>'override'); end if;
  return new;
end $$;
create trigger new_user_override after insert on auth.users for each row execute function new_user_override();
revoke execute on function new_user_override() from public, anon, authenticated;
