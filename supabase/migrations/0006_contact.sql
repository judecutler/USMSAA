-- How people are reached. The site is the record; email and text carry the conversation.
--
-- The rules, in one place:
--   1. An address or number is readable by its owner and the server. Others learn only "by email", "by text" or "on the site".
--   2. Every message queues exactly one delivery per recipient. Sending it twice is impossible, so retries are safe.
--   3. First contact is never a text. Texts need an accepted connection, a number confirmed by code, and the choice of "text".
--   4. A conversation with anyone under 18 uses email or the site only.
--   5. Either side can mute (keeps the thread, stops the emails) or block (ends it for both).

create table contact_prefs (
  profile_id uuid primary key references profiles on delete cascade,
  via text not null default 'email' check (via in ('email', 'sms', 'site')),
  phone text check (phone ~ '^\+[1-9]\d{7,14}$'), phone_ok boolean not null default false,
  linkedin_ok boolean not null default true,
  time_zone text check (length(time_zone) <= 64), sms_opt_in_at timestamptz, sms_stopped_at timestamptz,
  check (not phone_ok or phone is not null), check (via <> 'sms' or phone_ok)
);
-- An incoming text is matched to a person by number, so a confirmed number belongs to one account.
create unique index one_owner_per_phone on contact_prefs (phone) where phone_ok;
create table phone_codes (
  profile_id uuid primary key references profiles on delete cascade, phone text not null, code_hash text not null,
  tries int not null default 0, sent_at timestamptz not null default now(), expires_at timestamptz not null default now() + interval '15 minutes'
);
create table phone_sends (profile_id uuid not null references profiles on delete cascade, phone text not null, at timestamptz not null default now());
create table contact_mutes (
  connection_id uuid not null references connections on delete cascade, profile_id uuid not null references profiles on delete cascade,
  how text not null check (how in ('muted', 'blocked')), primary key (connection_id, profile_id)
);
-- via: how the sender wrote it. ext_id: hash of the provider's id, so a webhook delivered twice is stored once.
alter table messages add column via text not null default 'site' check (via in ('email', 'sms', 'site')), add column ext_id text unique;
create table deliveries (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references connections on delete cascade,
  message_id bigint references messages on delete cascade,          -- null means "they accepted"
  recipient uuid not null references profiles on delete cascade,
  state text not null default 'pending' check (state in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  channel text check (channel in ('email', 'sms', 'site')),
  tries int not null default 0, not_before timestamptz not null default now(), claimed_at timestamptz,
  provider_id text, error text, created_at timestamptz not null default now(),
  unique nulls not distinct (connection_id, message_id, recipient)
);
create index deliveries_due on deliveries (not_before) where state in ('pending', 'sending');

alter table contact_prefs enable row level security;
alter table phone_codes enable row level security;
alter table phone_sends enable row level security;
alter table contact_mutes enable row level security;
alter table deliveries enable row level security;
revoke all on contact_prefs, phone_codes, phone_sends, contact_mutes, deliveries from anon, authenticated;
grant select on contact_prefs to authenticated;
create policy own on contact_prefs for select using (profile_id = auth.uid());
-- Members say what they wrote, never how it arrived.
revoke insert on messages from authenticated;
grant insert (connection_id, sender, body) on messages to authenticated;

-- What a member may change about themselves. The number itself only changes through a code.
create function set_contact(v text default null, li boolean default null, tz text default null, forget_phone boolean default false) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if v = 'sms' and not is_adult(auth.uid()) then raise exception 'Texts are for members over 18'; end if;
  insert into contact_prefs (profile_id) values (auth.uid()) on conflict do nothing;
  if v = 'sms' and not exists (select 1 from contact_prefs where profile_id = auth.uid() and phone_ok) then raise exception 'Confirm your number first'; end if;
  update contact_prefs set linkedin_ok = coalesce(li, linkedin_ok), time_zone = coalesce(left(tz, 64), time_zone),
    sms_opt_in_at = case when v = 'sms' then now() else sms_opt_in_at end, via = coalesce(v, via) where profile_id = auth.uid();
  if forget_phone then
    update contact_prefs set via = case when via = 'sms' then 'email' else via end, phone_ok = false, phone = null where profile_id = auth.uid();
    delete from phone_codes where profile_id = auth.uid();
  end if;
end $$;

-- Number check, same shape as the school email check. Server only. Returns null when the text may be sent, otherwise the reason not to.
create function start_phone_code(uid uuid, num text, hash text) returns text language plpgsql security definer set search_path = public as $$
begin
  perform 1 from profiles where id = uid for update;  -- two requests at once count as two
  if not exists (select 1 from profiles where id = uid and verified = 'verified') then return 'Verify your account first.'; end if;
  if not is_adult(uid) then return 'Texts are for members over 18.'; end if;
  if num !~ '^\+[1-9]\d{7,14}$' then return 'Start with + and the country code, like +1 or +81.'; end if;
  if exists (select 1 from phone_sends where profile_id = uid and at > now() - interval '1 minute') then return 'Wait a minute before asking for another code.'; end if;
  if (select count(*) from phone_sends where (profile_id = uid or phone = num) and at > now() - interval '1 day') >= 4 then return 'That’s all the codes for today. Try again tomorrow.'; end if;
  insert into phone_sends (profile_id, phone) values (uid, num);
  insert into phone_codes (profile_id, phone, code_hash) values (uid, num, hash)
    on conflict (profile_id) do update set phone = excluded.phone, code_hash = excluded.code_hash, tries = 0, sent_at = now(), expires_at = now() + interval '15 minutes';
  return null;
end $$;
create function check_phone_code(uid uuid, hash text) returns text language plpgsql security definer set search_path = public as $$
declare c phone_codes;
begin
  update phone_codes set tries = tries + 1 where profile_id = uid returning * into c;
  if c.profile_id is null or c.expires_at < now() then return 'That code has expired. Ask for a new one.'; end if;
  if c.tries > 5 then return 'Too many tries. Ask for a new code.'; end if;
  if c.code_hash <> hash then return 'That code doesn’t match.'; end if;
  -- Whoever holds the phone now owns the number. Numbers get reassigned.
  update contact_prefs set via = case when via = 'sms' then 'email' else via end, phone_ok = false, phone = null where phone = c.phone and profile_id <> uid;
  insert into contact_prefs (profile_id, phone, phone_ok, via, sms_opt_in_at) values (uid, c.phone, true, 'sms', now())
    on conflict (profile_id) do update set phone = excluded.phone, phone_ok = true, via = 'sms', sms_opt_in_at = now(), sms_stopped_at = null;
  delete from phone_codes where profile_id = uid;
  return null;
end $$;

-- All anyone else learns about how to reach a member. No row for people who can't be contacted.
create function reach_of(to_slug text) returns table (via text, linkedin text) language sql stable security definer set search_path = public as $$
  select case when p.v = 'sms' and not is_adult(auth.uid()) then 'email' else p.v end, case when p.li and is_adult(auth.uid()) then p.linkedin end
  from (select coalesce(c.via, 'email') v, coalesce(c.linkedin_ok, true) li, t.linkedin from profiles t left join contact_prefs c on c.profile_id = t.id
    where t.slug = to_slug and t.verified = 'verified' and t.adult_on <= current_date) p
  where is_verified() $$;

create function set_mute(cid uuid, h text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from connections where id = cid and auth.uid() in (from_id, to_id)) then raise exception 'Conversation not found'; end if;
  if h is null then delete from contact_mutes where connection_id = cid and profile_id = auth.uid();
  else insert into contact_mutes values (cid, auth.uid(), h) on conflict (connection_id, profile_id) do update set how = excluded.how; end if;
end $$;
-- For each of my threads: did I mute it, and how each message travelled, oldest first.
create function my_threads() returns table (id uuid, how text, vias text[]) language sql stable security definer set search_path = public as $$
  select c.id, (select x.how from contact_mutes x where x.connection_id = c.id and x.profile_id = auth.uid()),
    (select array_agg(case when m.sender <> auth.uid() then m.via else coalesce((select case when d.state = 'sent' then d.channel when d.state in ('pending', 'sending') then 'waiting' end from deliveries d where d.message_id = m.id), 'site') end order by m.id)
     from messages m where m.connection_id = c.id)
  from connections c where auth.uid() in (c.from_id, c.to_id) $$;

create function blocked_between(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from contact_mutes x join connections c on c.id = x.connection_id where x.how = 'blocked' and ((c.from_id = a and c.to_id = b) or (c.from_id = b and c.to_id = a))) $$;
create function check_block() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from contact_mutes where connection_id = new.connection_id and how = 'blocked') then raise exception 'This conversation has ended.'; end if;
  return new;
end $$;
create trigger check_block before insert on messages for each row execute function check_block();
create function queue_delivery() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into deliveries (connection_id, message_id, recipient)
    select c.id, new.id, r.who from connections c cross join lateral (select case when c.from_id = new.sender then c.to_id else c.from_id end as who) r
    where c.id = new.connection_id and not exists (select 1 from contact_mutes x where x.connection_id = c.id and x.profile_id = r.who)
    on conflict do nothing;
  return new;
end $$;
create trigger queue_delivery after insert on messages for each row execute function queue_delivery();

-- As in 0001, plus: a block also stops new requests between the two, and a second request says so plainly.
create or replace function request_connection(to_slug text, k text, msg text) returns uuid language plpgsql security definer set search_path = public as $$
declare t profiles; cid uuid;
begin
  if not is_verified() then raise exception 'Verify your account first'; end if;
  select * into t from profiles where slug = to_slug and verified = 'verified' and adult_on <= current_date;
  if t.id is null or blocked_between(auth.uid(), t.id) then raise exception 'Member not found'; end if;  -- same answer for a minor as for nobody
  if not is_adult(auth.uid()) and not (k = 'mentor' and 'mentoring' = any (t.open_to)) then
    raise exception 'Members under 18 can only ask people who offer mentoring'; end if;
  if exists (select 1 from connections where from_id = auth.uid() and to_id = t.id) then raise exception 'You already have a conversation with them.'; end if;
  if (select count(*) from connections where from_id = auth.uid() and created_at > now() - interval '1 day') >= 15 then
    raise exception 'Daily limit reached'; end if;
  insert into connections (from_id, to_id, kind) values (auth.uid(), t.id, k) returning id into cid;
  insert into messages (connection_id, sender, body) values (cid, auth.uid(), msg);
  return cid;
end $$;
-- As in 0001, plus: the person who asked hears about a yes. A no stays quiet.
create or replace function answer_connection(cid uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  update connections set state = case when ok then 'accepted' else 'declined' end where id = cid and to_id = auth.uid() and state = 'pending' returning from_id into who;
  if who is null then raise exception 'Nothing to answer'; end if;
  if ok and not exists (select 1 from contact_mutes where connection_id = cid) then insert into deliveries (connection_id, recipient) values (cid, who) on conflict do nothing; end if;
end $$;

-- A reply that came in by email or text. Server only, after the token, signature and sender have been checked.
-- Returns stored, repeat, or why it was refused. A reply to a pending request, from the person asked, accepts it.
create function relay_inbound(cid uuid, uid uuid, txt text, how text, ext text) returns text language plpgsql security definer set search_path = public as $$
declare c connections;
begin
  if exists (select 1 from messages where ext_id = ext) then return 'repeat'; end if;
  select * into c from connections where id = cid for update;
  if c.id is null or uid not in (c.from_id, c.to_id) or not exists (select 1 from profiles where id = uid and verified = 'verified') then return 'not_yours'; end if;
  if c.state = 'declined' or exists (select 1 from contact_mutes where connection_id = cid and contact_mutes.how = 'blocked') then return 'ended'; end if;
  if c.state = 'pending' and uid <> c.to_id then return 'waiting'; end if;
  if (select count(*) from messages where sender = uid and created_at > now() - interval '1 hour') >= 60 then return 'too_many'; end if;
  if c.state = 'pending' then update connections set state = 'accepted' where id = cid; end if;
  insert into messages (connection_id, sender, body, via, ext_id) values (cid, uid, txt, relay_inbound.how, ext) on conflict (ext_id) do nothing;
  return case when found then 'stored' else 'repeat' end;
end $$;
-- Hands out work once. Two workers never get the same row. A worker that died gives its rows back after ten minutes,
-- except texts: the text service can't tell a repeat from a new message, so an unfinished text is left alone.
create function claim_deliveries(lim int, thread_of uuid default null) returns setof deliveries language sql security definer set search_path = public as $$
  update deliveries set state = 'sending', claimed_at = now(), tries = tries + 1 where id in (
    select d.id from deliveries d join connections c on c.id = d.connection_id
    where ((d.state = 'pending' and d.not_before <= now()) or (d.state = 'sending' and d.claimed_at < now() - interval '10 minutes' and d.channel is distinct from 'sms'))
      and (thread_of is null or (thread_of in (c.from_id, c.to_id) and d.recipient <> thread_of))
    order by d.created_at limit lim for update of d skip locked) returning * $$;

revoke execute on function set_contact(text, boolean, text, boolean), start_phone_code(uuid, text, text), check_phone_code(uuid, text), reach_of(text), set_mute(uuid, text), my_threads(),
  blocked_between(uuid, uuid), check_block(), queue_delivery(), relay_inbound(uuid, uuid, text, text, text), claim_deliveries(int, uuid) from public, anon, authenticated;
grant execute on function set_contact(text, boolean, text, boolean), reach_of(text), set_mute(uuid, text), my_threads() to authenticated;
-- The server signs in as service_role. Absent in the test database.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on contact_prefs, phone_codes, phone_sends, contact_mutes, deliveries to service_role;
    grant execute on function start_phone_code(uuid, text, text), check_phone_code(uuid, text), relay_inbound(uuid, uuid, text, text, text), claim_deliveries(int, uuid) to service_role;
  end if;
end $$;
