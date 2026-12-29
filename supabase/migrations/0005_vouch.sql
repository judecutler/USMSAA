-- Vouching: two members who knew you say yes, and you're verified. No moderator needed.
--   1. Only verified adults can vouch, 10 times a year at most, and not within 30 days of being vouched in themselves.
--   2. Under-18s can't ask. They have a school email, and asking would show their name to strangers.
--   3. At most 5 people asked in 30 days. Vouches can't go in a circle.
--   4. Two "no" answers stop the automatic route and send the person to the moderators.
--   5. The member search gives a members-only person only to someone who typed their full first and last name.
create table vouches (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references profiles on delete cascade, voucher uuid not null references profiles on delete cascade,
  note text not null check (length(note) between 3 and 200),
  state text not null default 'asked' check (state in ('asked', 'yes', 'no')),
  created_at timestamptz not null default now(), answered_at timestamptz,
  spent_at timestamptz,                -- set when this yes verified someone, so it can't do it again after a moderator undoes it
  check (requester <> voucher), unique (requester, voucher)
);
create index on vouches (voucher);
create table vouch_searches (profile_id uuid not null references profiles on delete cascade, at timestamptz not null default now());
create index on vouch_searches (profile_id, at);
alter table vouches enable row level security;
alter table vouch_searches enable row level security;
create policy moderators on vouches for select using (is_moderator());
revoke all on vouches, vouch_searches from anon, authenticated;
grant select on vouches to authenticated;

create function plain(t text) returns text language sql immutable set search_path = public as
  $$ select lower(regexp_replace(normalize(coalesce(t, ''), NFD), '[\u0300-\u036f]', '', 'g')) $$;
-- What search compares: no accents, dots or doubled spaces, so "ej king" finds E.J. King.
create function fold(t text) returns text language sql immutable set search_path = public as
  $$ select trim(regexp_replace(regexp_replace(plain(t), '[.''’]', '', 'g'), '[^[:alnum:]]+', ' ', 'g')) $$;

-- Why this person can't vouch right now, or null if they can.
create function vouch_block(uid uuid) returns text language sql stable security definer set search_path = public as $$
  select case
    when p.id is null or p.verified <> 'verified' or not is_adult(uid) then 'Only verified members over 18 can vouch.'
    when p.verified_by = 'vouch' and (exists (select 1 from vouches where requester = uid and spent_at > now() - interval '30 days')
      or exists (select 1 from verifications where profile_id = uid and method = 'vouch' and state = 'approved' and reviewed_at > now() - interval '30 days'))
      then 'Members vouched for you less than 30 days ago. You can vouch for others after that.'
    when (select count(*) from vouches where voucher = uid and state = 'yes' and answered_at > now() - interval '1 year') >= 10 then 'You''ve vouched for 10 people this year, which is the limit.'
  end from (select uid as u) x left join profiles p on p.id = x.u $$;

-- True if r has vouched for v, directly or through other people.
create function vouch_circle(r uuid, v uuid) returns boolean language sql stable security definer set search_path = public as $$
  with recursive reached(id) as (select requester from vouches where voucher = r and state = 'yes'
    union select x.requester from vouches x join reached on x.voucher = reached.id where x.state = 'yes')
  select exists (select 1 from reached where id = v) $$;

create function find_vouchers(q text) returns table (slug text, full_name text, school text, class_year int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare me profiles; k text := fold(left(q, 100));
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Sign in first.'; end if;
  if not is_adult(me.id) then raise exception 'Members under 18 verify with a school email instead.'; end if;
  if length(regexp_replace(k, '[^[:alpha:]]', '', 'g')) < 3 then return; end if;
  delete from vouch_searches where profile_id = me.id and at < now() - interval '1 day';
  if (select count(*) filter (where at > now() - interval '1 hour') >= 60 or count(*) >= 200 from vouch_searches where profile_id = me.id) then
    raise exception 'That''s a lot of searches. Try again in an hour.'; end if;
  insert into vouch_searches (profile_id) values (me.id);
  return query select p.slug, p.full_name, p.school, p.class_year
    from profiles p cross join lateral (select fold(p.full_name) as n, fold(p.school) as s) f
    where p.id <> me.id and p.verified = 'verified' and p.adult_on <= current_date and vouch_block(p.id) is null
      and case when p.visibility = 'public' then position(k in f.n) > 0 or position(k in f.s) > 0
        else position(' ' in k) > 0 and k in (f.n, split_part(f.n, ' ', 1) || ' ' || regexp_replace(f.n, '^.* ', '')) end
    order by position(k in f.n) = 0, p.school is distinct from me.school, p.full_name limit 8;
end $$;

create function ask_vouch(to_slug text, msg text) returns uuid language plpgsql security definer set search_path = public as $$
declare me profiles; v uuid; vid uuid;
begin
  select * into me from profiles where id = auth.uid() for update;  -- one ask at a time, so the limit holds
  if me.id is null then raise exception 'Sign in first.'; end if;
  if not is_adult(me.id) then raise exception 'Members under 18 verify with a school email instead.'; end if;
  if me.verified = 'verified' then raise exception 'You''re already verified.'; end if;
  if me.full_name = 'New member' then raise exception 'Add your name first.'; end if;
  msg := trim(coalesce(msg, ''));
  if length(msg) not between 3 and 200 then raise exception 'Add one line on how you know them.'; end if;
  if msg ~* 'https?:|www\.' then raise exception 'Leave links out of the note.'; end if;
  select id into v from profiles where slug = to_slug and id <> me.id and vouch_block(id) is null;
  if v is null then raise exception 'We can''t ask that person. Pick someone else.'; end if;  -- same answer for a minor as for nobody
  if exists (select 1 from vouches where requester = me.id and voucher = v) then raise exception 'You already asked them.'; end if;
  if vouch_circle(me.id, v) then raise exception 'You vouched for them, or for someone who did, so they can''t vouch for you.'; end if;
  if (select count(*) from vouches where requester = me.id and created_at > now() - interval '30 days') >= 5 then
    raise exception 'You can ask 5 people in 30 days. Use another way to verify, or wait for answers.'; end if;
  insert into vouches (requester, voucher, note) values (me.id, v, msg) returning id into vid;
  return vid;
end $$;

-- What moderators read first on a request. Square brackets are taken out of what members type, so nobody can fake it.
create function vouch_mark(r uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce('[Site check: ' || nullif(concat_ws('. ', case when exists (select 1 from profiles where id = r and verified = 'verified') then 'already verified' end,
      count(*) filter (where v.state = 'yes') || ' verified member(s) said yes: ' || string_agg(translate(p.full_name, '[]', '()'), ', ') filter (where v.state = 'yes'),
      count(*) filter (where v.state = 'no') || ' said no: ' || string_agg(translate(p.full_name, '[]', '()'), ', ') filter (where v.state = 'no')), '') || '] ', '')
  from vouches v join profiles p on p.id = v.voucher where v.requester = r and v.state <> 'asked' having count(*) > 0 $$;
create function mark_verification() returns trigger language plpgsql security definer set search_path = public as $$
begin new.note := left(coalesce(vouch_mark(new.profile_id), '') || translate(coalesce(new.note, ''), '[]', '()'), 2000); return new; end $$;
create trigger mark_verification before insert on verifications for each row execute function mark_verification();
-- A vouch request in the queue is made by the site, never typed in by a member.
alter policy submit on verifications with check (
  profile_id = auth.uid() and state = 'pending' and method not in ('dodea_email', 'vouch', 'override')
  and (file_path is null or file_path like auth.uid()::text || '/%'));

create function answer_vouch(vid uuid, yes boolean) returns void language plpgsql security definer set search_path = public as $$
declare r profiles; ask vouches; why text; y int; n int;
begin
  if yes is null then raise exception 'Say yes or no.'; end if;
  select * into ask from vouches where id = vid and voucher = auth.uid();
  if ask.id is null then raise exception 'Nothing to answer.'; end if;
  -- Both people, always in the same order: two answers at once are counted one after the other.
  perform 1 from profiles where id in (ask.requester, ask.voucher) order by id for update;
  select * into ask from vouches where id = vid and state = 'asked';
  select * into r from profiles where id = ask.requester;
  if ask.id is null or not is_adult(r.id) then raise exception 'Nothing to answer.'; end if;
  if yes then
    why := vouch_block(auth.uid()); if why is not null then raise exception '%', why; end if;
    if vouch_circle(r.id, auth.uid()) then raise exception 'They vouched for you, or for someone who did, so you can''t vouch for them.'; end if;
  elsif not is_verified() or not is_adult(auth.uid()) then raise exception 'Only verified members over 18 can vouch.'; end if;
  update vouches set state = case when yes then 'yes' else 'no' end, answered_at = now() where id = vid;
  if r.verified = 'verified' then return; end if;

  -- A yes stops counting if the person who gave it has since lost their own verification.
  select count(*) filter (where v.state = 'yes' and v.spent_at is null and p.verified = 'verified'), count(*) filter (where v.state = 'no')
    into y, n from vouches v join profiles p on p.id = v.voucher where v.requester = r.id;
  if y >= 2 and n < 2 then
    update vouches v set spent_at = now() from profiles p where p.id = v.voucher and v.requester = r.id and v.state = 'yes' and v.spent_at is null and p.verified = 'verified';
    update profiles set verified = 'verified', verified_by = 'vouch' where id = r.id;
    -- One with a file stays in the queue: deciding it is what deletes the file.
    update verifications set state = 'approved', reviewed_at = now() where profile_id = r.id and state = 'pending' and file_path is null;
  elsif n = 2 and not yes and not exists (select 1 from verifications where profile_id = r.id and state = 'pending') then
    insert into verifications (profile_id, method) values (r.id, 'vouch');
  end if;
  update verifications set note = left(coalesce(vouch_mark(r.id), '') || regexp_replace(coalesce(note, ''), '^\[[^\]]*\] ', ''), 2000) where profile_id = r.id and state = 'pending';
end $$;

-- What you asked, and what you've been asked. Nothing here for anyone else.
create view my_vouches with (security_barrier) as
  select v.id, v.state, v.requester = auth.uid() as outgoing, o.full_name as name, case when v.requester = auth.uid() then o.slug end as slug,
    o.school, o.class_year, v.note, v.created_at
  from vouches v join profiles o on o.id = case when v.requester = auth.uid() then v.voucher else v.requester end
  where v.requester = auth.uid() or (v.voucher = auth.uid() and v.state = 'asked' and o.verified <> 'verified' and o.adult_on <= current_date);
revoke all on my_vouches from anon, authenticated;
grant select on my_vouches to authenticated;

create function member_slug(nm text, uid uuid) returns text language sql immutable set search_path = public as
  $$ select coalesce(nullif(trim(both '-' from regexp_replace(plain(nm), '[^a-z0-9]+', '-', 'g')), ''), 'member') || '-' || substr(uid::text, 1, 6) $$;

-- Same guard as 0003, plus two exceptions: two yeses spent in this very transaction verify someone,
-- and the first real name typed after an email sign-up replaces "new-member" in the profile's address, once.
create or replace function guard_profile() returns trigger language plpgsql security definer set search_path = public as $$
declare o boolean; birth boolean;
begin
  if auth.uid() is not null and not is_moderator() then
    if tg_op = 'INSERT' then new.verified := 'unverified'; new.verified_by := null;
    else
      select true, reset_birth into o, birth from override_codes where used_by = old.id and used_at = now() limit 1;
      if o is null and (select count(*) from vouches where requester = old.id and spent_at = now()) < 2 then
        if not (pg_trigger_depth() > 1 and old.verified = 'unverified' and new.verified = 'pending') then new.verified := old.verified; end if;
        new.verified_by := old.verified_by;
      end if;
      new.slug := case when old.slug = member_slug('New member', old.id) and old.verified = 'unverified' then member_slug(new.full_name, old.id) else old.slug end;
      new.id := old.id;
      if old.adult_on is not null and birth is not true then new.adult_on := old.adult_on; end if;
    end if;
  end if;
  if new.adult_on is null or new.adult_on > current_date then new.visibility := 'private'; end if;
  return new;
end $$;

revoke execute on function plain(text), fold(text), vouch_block(uuid), vouch_circle(uuid, uuid), find_vouchers(text), ask_vouch(text, text), vouch_mark(uuid), mark_verification(), answer_vouch(uuid, boolean), member_slug(text, uuid) from public, anon, authenticated;
grant execute on function find_vouchers(text), ask_vouch(text, text), answer_vouch(uuid, boolean) to authenticated;
