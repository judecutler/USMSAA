-- USMSAA schema. Privacy rules live here, in the database, so no front-end bug can leak a profile.
--
-- The rules, in one place:
--   1. Nobody is listed until verified.
--   2. "public" profiles are readable by anyone. "private" ones only by verified members.
--   3. Bases lived on, fun facts and home area never leave the verified side.
--   4. Anyone under 18 (or with no birth month given) is never listed to anyone, and cannot be set to public.
--   5. Adults cannot start contact with a minor. A minor can ask an adult who offers mentoring.
--   6. Members cannot verify themselves or make themselves moderators.

create type member_role as enum ('alum', 'student', 'educator');
create type visibility as enum ('private', 'public');
create type verify_state as enum ('unverified', 'pending', 'verified');
create type review_state as enum ('pending', 'approved', 'rejected');
create type verify_method as enum ('dodea_email', 'transcript', 'diploma', 'schoolinks', 'vouch', 'other');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  slug text unique not null,
  full_name text not null check (length(full_name) between 2 and 80),
  role member_role not null default 'alum',
  adult_on date,                       -- the date they turn 18. The birth date itself is never stored.
  photo_url text,
  headline text check (length(headline) <= 140),
  bio text check (length(bio) <= 1200),
  school text, class_year int check (class_year between 1940 and 2050),
  career jsonb not null default '[]', education jsonb not null default '[]',
  stops jsonb not null default '[]',   -- [{base, from, to}]
  fun_facts text[] not null default '{}',
  open_to text[] not null default '{}' check (open_to <@ array['mentoring','speaking','hiring','shadowing']),
  topics text[] not null default '{}',
  area text,                           -- state or country only, never a city
  linkedin text check (linkedin is null or linkedin ~ '^https://([a-z]+\.)?linkedin\.com/'),
  visibility visibility not null default 'private',
  verified verify_state not null default 'unverified',
  verified_by verify_method,
  created_at timestamptz not null default now(),
  constraint thirteen_or_older check (adult_on is null or adult_on <= current_date + interval '5 years 1 month')
);
create table moderators (id uuid primary key references auth.users on delete cascade);

create function is_moderator() returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from moderators where id = auth.uid()) $$;
create function is_verified() returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from profiles where id = auth.uid() and verified = 'verified') $$;
create function is_adult(uid uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select coalesce((select adult_on <= current_date from profiles where id = uid), false) $$;

-- Rules 4 and 6, on every write.
create function guard_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_moderator() then
    if tg_op = 'INSERT' then new.verified := 'unverified'; new.verified_by := null;
    else
      -- The one change a member may cause: unverified to pending, through the mark_pending trigger.
      if not (pg_trigger_depth() > 1 and old.verified = 'unverified' and new.verified = 'pending') then new.verified := old.verified; end if;
      new.verified_by := old.verified_by; new.slug := old.slug; new.id := old.id;
      -- Once set, a birth month can only be changed by a moderator.
      if old.adult_on is not null then new.adult_on := old.adult_on; end if;
    end if;
  end if;
  if new.adult_on is null or new.adult_on > current_date then new.visibility := 'private'; end if;
  return new;
end $$;
create trigger guard_profile before insert or update on profiles for each row execute function guard_profile();

-- Sign-up: the join form travels as user metadata and becomes the profile.
create function new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'); nm text;
begin
  nm := left(coalesce(nullif(trim(m->>'full_name'), ''), nullif(trim(m->>'name'), ''), 'New member'), 80);
  insert into profiles (id, slug, full_name, role, adult_on, photo_url, school, class_year)
  values (new.id,
    trim(both '-' from regexp_replace(lower(nm), '[^a-z0-9]+', '-', 'g')) || '-' || substr(new.id::text, 1, 6),
    nm,
    case when m->>'role' in ('alum','student','educator') then (m->>'role')::member_role else 'alum' end,
    case when m->>'adult_on' ~ '^\d{4}-\d{2}-\d{2}$' then (m->>'adult_on')::date end,
    m->>'picture', m->>'school',
    case when m->>'class_year' ~ '^\d{4}$' then (m->>'class_year')::int end);
  return new;
end $$;
create trigger new_user after insert on auth.users for each row execute function new_user();

alter table profiles enable row level security;
alter table moderators enable row level security;
create policy own_read on profiles for select using (id = auth.uid() or is_moderator());
create policy own_write on profiles for update using (id = auth.uid() or is_moderator());
create policy self on moderators for select using (id = auth.uid());

-- The only way anyone sees anyone else (rules 1 to 4).
create view directory with (security_barrier) as
  select p.slug, p.full_name, p.role, p.photo_url, p.headline, p.bio, p.school, p.class_year, p.career, p.education,
    p.open_to, p.topics, p.visibility, p.linkedin,
    case when is_verified() then p.stops end as stops,
    case when is_verified() then p.fun_facts end as fun_facts,
    case when is_verified() then p.area end as area
  from profiles p
  where p.verified = 'verified' and p.adult_on <= current_date and (p.visibility = 'public' or is_verified());

-- "How many alumni in this area": no area with fewer than five people is ever reported.
create view area_counts with (security_barrier) as
  select area, count(*)::int as members from profiles
  where verified = 'verified' and area is not null and adult_on <= current_date
  group by area having count(*) >= 5;

-- Verification -------------------------------------------------------------------------------------
create table verifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles on delete cascade default auth.uid(),
  method verify_method not null,
  file_path text, note text check (length(note) <= 2000),
  state review_state not null default 'pending',
  reviewed_by uuid, reviewed_at timestamptz, created_at timestamptz not null default now()
);
alter table verifications enable row level security;
create policy mine on verifications for select using (profile_id = auth.uid() or is_moderator());
create policy submit on verifications for insert with check (
  profile_id = auth.uid() and state = 'pending' and method <> 'dodea_email'
  and (file_path is null or file_path like auth.uid()::text || '/%'));
create function mark_pending() returns trigger language plpgsql security definer set search_path = public as $$
begin update profiles set verified = 'pending' where id = new.profile_id and verified = 'unverified'; return new; end $$;

create trigger mark_pending after insert on verifications for each row execute function mark_pending();

create function decide_verification(vid uuid, ok boolean) returns text language plpgsql security definer set search_path = public as $$
declare v verifications;
begin
  if not is_moderator() then raise exception 'moderators only'; end if;
  update verifications set state = case when ok then 'approved' else 'rejected' end::review_state, reviewed_by = auth.uid(), reviewed_at = now()
    where id = vid and state = 'pending' returning * into v;
  if v.id is null then raise exception 'already reviewed'; end if;
  update profiles set verified = case when ok then 'verified' else 'unverified' end::verify_state,
    verified_by = case when ok then v.method end where id = v.profile_id and (ok or verified <> 'verified');
  return v.file_path;  -- the app deletes this file straight away
end $$;

-- One-time codes for school addresses. Only the server (service role) touches this table.
create table email_codes (
  profile_id uuid primary key references profiles on delete cascade,
  email text not null, code_hash text not null, tries int not null default 0, expires_at timestamptz not null
);
create table used_school_emails (email_hash text primary key, profile_id uuid not null references profiles on delete cascade);
alter table email_codes enable row level security;
alter table used_school_emails enable row level security;

-- Connections and messages (rule 5) -----------------------------------------------------------------
create table connections (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references profiles on delete cascade, to_id uuid not null references profiles on delete cascade,
  kind text not null check (kind in ('connect', 'mentor', 'speak')),
  state text not null default 'pending' check (state in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(), check (from_id <> to_id), unique (from_id, to_id)
);
create table messages (
  id bigint generated always as identity primary key,
  connection_id uuid not null references connections on delete cascade,
  sender uuid not null references profiles on delete cascade,
  body text not null check (length(body) between 1 and 4000), created_at timestamptz not null default now()
);
alter table connections enable row level security;
alter table messages enable row level security;
create policy mine on connections for select using (auth.uid() in (from_id, to_id) or is_moderator());
create policy mine on messages for select using (exists (select 1 from connections c where c.id = connection_id and (auth.uid() in (c.from_id, c.to_id) or is_moderator())));
create policy send on messages for insert with check (sender = auth.uid() and is_verified() and exists (
  select 1 from connections c where c.id = connection_id and c.state = 'accepted' and auth.uid() in (c.from_id, c.to_id)));

create function request_connection(to_slug text, k text, msg text) returns uuid language plpgsql security definer set search_path = public as $$
declare t profiles; cid uuid;
begin
  if not is_verified() then raise exception 'Verify your account first'; end if;
  select * into t from profiles where slug = to_slug and verified = 'verified' and adult_on <= current_date;
  if t.id is null then raise exception 'Member not found'; end if;  -- same answer for a minor as for nobody
  if not is_adult(auth.uid()) and not (k = 'mentor' and 'mentoring' = any (t.open_to)) then
    raise exception 'Members under 18 can only ask people who offer mentoring'; end if;
  if (select count(*) from connections where from_id = auth.uid() and created_at > now() - interval '1 day') >= 15 then
    raise exception 'Daily limit reached'; end if;
  insert into connections (from_id, to_id, kind) values (auth.uid(), t.id, k) returning id into cid;
  insert into messages (connection_id, sender, body) values (cid, auth.uid(), msg);
  return cid;
end $$;
create function answer_connection(cid uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  update connections set state = case when ok then 'accepted' else 'declined' end where id = cid and to_id = auth.uid() and state = 'pending';
  if not found then raise exception 'Nothing to answer'; end if;
end $$;
-- A minor appears to the other side by first name only.
create view my_connections with (security_barrier) as
  select c.id, c.kind, c.state, c.created_at, c.from_id = auth.uid() as outgoing,
    case when o.adult_on <= current_date then o.full_name else split_part(o.full_name, ' ', 1) end as name,
    case when o.adult_on <= current_date then o.slug end as slug,
    not coalesce(o.adult_on <= current_date, false) as minor
  from connections c join profiles o on o.id = case when c.from_id = auth.uid() then c.to_id else c.from_id end
  where auth.uid() in (c.from_id, c.to_id);

-- Community, history, scholarships, news -----------------------------------------------------------
create table posts (
  id uuid primary key default gen_random_uuid(), author uuid references profiles on delete set null default auth.uid(),
  kind text not null check (kind in ('victory', 'memory', 'reunion', 'history')),
  base text not null, title text not null check (length(title) <= 140), body text not null check (length(body) <= 4000),
  year int, source_url text check (source_url ~ '^https?://'),
  state review_state not null default 'pending', created_at timestamptz not null default now()
);
alter table posts enable row level security;
create policy read on posts for select using (is_moderator() or author = auth.uid() or (state = 'approved' and (kind = 'history' or is_verified())));
create policy write on posts for insert with check (author = auth.uid() and is_verified() and state = 'pending');
create policy moderate on posts for update using (is_moderator());

create table scholarships (
  id text primary key, name text not null, url text not null check (url ~ '^https?://'), amount text, deadline date, deadline_note text,
  who text, overseas text not null default 'unclear' check (overseas in ('yes', 'some', 'unclear', 'no')), overseas_note text,
  kind text not null default 'scholarship', checked_at date, bot_note text, bot_at timestamptz
);
alter table scholarships enable row level security;
create policy read on scholarships for select using (true);
create policy moderate on scholarships for all using (is_moderator()) with check (is_moderator());

create table scholarship_reports (
  id uuid primary key default gen_random_uuid(), name text not null, url text not null check (url ~ '^https?://'),
  problem text not null check (problem in ('no_apo', 'states_only', 'zip', 'phone', 'other')), detail text check (length(detail) <= 2000),
  reporter uuid references profiles on delete set null default auth.uid(), found_by text not null default 'member',
  state text not null default 'new' check (state in ('new', 'confirmed', 'contacted', 'fixed', 'dismissed')), created_at timestamptz not null default now()
);
alter table scholarship_reports enable row level security;
create policy read on scholarship_reports for select using (state in ('confirmed', 'contacted', 'fixed') or reporter = auth.uid() or is_moderator());
create policy write on scholarship_reports for insert with check (auth.uid() is not null and reporter = auth.uid() and state = 'new' and found_by = 'member');
create policy moderate on scholarship_reports for update using (is_moderator());

create table news (url text primary key check (url ~ '^https://'), title text not null, source text not null, published date not null, hidden boolean not null default false);
alter table news enable row level security;
create policy read on news for select using (not hidden or is_moderator());
create policy moderate on news for update using (is_moderator());

create table flags (id uuid primary key default gen_random_uuid(), slug text not null, reason text not null check (length(reason) <= 2000),
  reporter uuid default auth.uid(), done boolean not null default false, created_at timestamptz not null default now());
alter table flags enable row level security;
create policy write on flags for insert with check (auth.uid() is not null and reporter = auth.uid());
create policy moderate on flags for all using (is_moderator());

-- Grants. Views run as their owner, so these lines are what decides who can reach them.
grant usage on schema public to anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
grant select on directory, area_counts, scholarships, scholarship_reports, news, posts to anon, authenticated;
grant select, update on profiles to authenticated;
grant select on moderators, verifications, connections, messages, my_connections, flags to authenticated;
grant insert on verifications, messages, posts, scholarship_reports, flags to authenticated;
grant update on posts, scholarship_reports, scholarships, news, flags to authenticated;
grant insert, delete on scholarships to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function is_verified(), is_moderator(), is_adult(uuid) to anon, authenticated;
grant execute on function request_connection(text, text, text), answer_connection(uuid, boolean), decide_verification(uuid, boolean) to authenticated;
