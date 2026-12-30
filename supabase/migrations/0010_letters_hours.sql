-- Varsity letters: what someone played or did. They say so themselves. Medals come from the archive, where each one is claimed and checked.
alter table profiles add column sports text[] not null default '{}' check (cardinality(sports) <= 12 and array_to_string(sports, ',') ~ '^([a-z-]{1,30}(,[a-z-]{1,30})*)?$');
create or replace view directory with (security_barrier) as
  select p.slug, p.full_name, p.role, p.photo_url, p.headline, p.bio, p.school, p.class_year, p.career, p.education, p.open_to, p.topics, p.visibility,
    case when coalesce((select c.linkedin_ok from contact_prefs c where c.profile_id = p.id), true) and (auth.uid() is null or exists (select 1 from profiles me where me.id = auth.uid() and me.adult_on <= current_date)) then p.linkedin end as linkedin,
    case when is_verified() then p.stops end as stops, case when is_verified() then p.fun_facts end as fun_facts, case when is_verified() then p.area end as area, p.sports
  from profiles p where p.verified = 'verified' and p.adult_on <= current_date and (p.visibility = 'public' or is_verified());

-- Service hours. The person who helped writes down the time, and the person they helped says yes or no.
--   1. Only a verified adult who was asked for advice, or invited to speak, can log time, and only in that conversation.
--   2. Nobody can confirm their own hours. Nothing counts until the other person says yes.
--   3. One entry a day for each conversation, from 10 minutes to 8 hours, never in the future or before the conversation began.
--   4. The record never names the other person, who may be under 18. It stays if they delete their account.
create table service_hours (
  id uuid primary key default gen_random_uuid(),
  helper uuid not null references profiles on delete cascade,
  connection_id uuid references connections on delete set null,
  kind text not null check (kind in ('mentor', 'speak')), day date not null, minutes int not null check (minutes between 10 and 480),
  state text not null default 'asked' check (state in ('asked', 'yes', 'no')), created_at timestamptz not null default now(), answered_at timestamptz,
  unique (connection_id, day)
);
create index on service_hours (helper);
alter table service_hours enable row level security;
revoke all on service_hours from public, anon, authenticated;

create function log_hours(cid uuid, d date, mins int) returns void language plpgsql security definer set search_path = public as $$
declare c connections;
begin
  if not is_verified() or not is_adult(auth.uid()) then raise exception 'Service hours are for verified members over 18.'; end if;
  select * into c from connections where id = cid and to_id = auth.uid() and kind in ('mentor', 'speak');
  if c.id is null then raise exception 'You can log time when someone asked you for advice or invited you to speak.'; end if;
  if c.state <> 'accepted' or exists (select 1 from contact_mutes where connection_id = cid and how = 'blocked') then raise exception 'This conversation isn''t open.'; end if;
  if d is null or d > current_date + 1 or d < c.created_at::date - 1 then raise exception 'Pick a day since this conversation began.'; end if;
  if mins is null or mins not between 10 and 480 then raise exception 'Enter between 10 minutes and 8 hours.'; end if;
  delete from service_hours where connection_id = cid and day = d and state = 'asked';
  if exists (select 1 from service_hours where connection_id = cid and day = d) then raise exception 'That day is already on your record.'; end if;
  insert into service_hours (helper, connection_id, kind, day, minutes) values (auth.uid(), cid, c.kind, d, mins);
end $$;
create function answer_hours(hid uuid, yes boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_verified() then raise exception 'Verify your account first'; end if;
  update service_hours h set state = case when yes then 'yes' else 'no' end, answered_at = now()
    from connections c where h.id = hid and h.state = 'asked' and c.id = h.connection_id and c.from_id = auth.uid();
  if not found then raise exception 'Nothing to answer.'; end if;
end $$;
create view my_hours with (security_barrier) as
  select h.id, h.connection_id, h.kind, h.day, h.minutes, h.state, h.helper = auth.uid() as mine
  from service_hours h left join connections c on c.id = h.connection_id where h.helper = auth.uid() or (c.from_id = auth.uid() and h.state = 'asked');
revoke all on my_hours from public, anon, authenticated; grant select on my_hours to authenticated;
revoke execute on function log_hours(uuid, date, int), answer_hours(uuid, boolean) from public, anon;
grant execute on function log_hours(uuid, date, int), answer_hours(uuid, boolean) to authenticated;
