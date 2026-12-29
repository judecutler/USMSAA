-- The archive: one table of results. Podiums, school titles, record books and members' wins are all computed from it (src/lib/archive.ts).
--
-- The rules, in one place:
--   1. Nobody reads the results table. Everyone reads results_public, which holds back names.
--   2. A name from the last five calendar years is hidden, because its owner could still be under 18. It appears early only
--      once the person has claimed the row, is a verified adult, and is someone the viewer can already see in the directory.
--   3. A claim by anyone under 18 hides the name on that row, whatever its year. They still see it as theirs.
--   4. Members' rows wait until a second member sends the same thing or a moderator approves. Moderators' rows go straight in.
--   5. One person can hold an individual row. Team rows, doubles and relays can have several.
--   6. Nothing a member is told reveals a hidden name.

-- Filled by supabase/seed-archive.sql from src/data/schools.ts and src/lib/archive.ts. Until then every row waits for a moderator.
create table archive_schools (id text primary key, names text[] not null, base text not null);
create table archive_activities (id text primary key, rules jsonb not null default '[]');  -- [{match, unit, better, lo, hi}], first match wins

create table results (
  id text primary key default 'r-' || replace(gen_random_uuid()::text, '-', ''),
  series text check (series in ('far-east', 'euros')),
  activity text not null check (activity ~ '^[a-z0-9-]{2,40}$'),
  year int not null check (year between 1946 and 2100),
  kind text not null check (kind in ('team', 'individual', 'award')),
  division text check (division in ('I', 'II', 'III')),
  event text check (length(event) <= 80), place int check (place between 1 and 500),
  school text, school_text text check (length(school_text) <= 80),
  name text check (length(name) <= 160), mark text check (length(mark) <= 40), note text check (length(note) <= 300),
  src text not null check (length(src) between 1 and 500),
  name_off boolean not null default false,          -- someone asked, and it stays off
  state review_state not null default 'pending', checks text[] not null default '{}',
  submitted_by uuid references profiles on delete set null, confirmed_by uuid references profiles on delete set null,
  reviewed_by uuid, created_at timestamptz not null default now(),
  check (school is not null or school_text is not null), check (kind = 'team' or event is not null)
);
create index on results (activity, year); create index on results (school); create index on results (submitted_by, created_at);

create table result_claims (
  id uuid primary key default gen_random_uuid(),
  result_id text not null references results on delete cascade, profile_id uuid not null references profiles on delete cascade,
  solo boolean not null, state review_state not null default 'pending', created_at timestamptz not null default now(),
  unique (result_id, profile_id)
);
create unique index one_holder on result_claims (result_id) where solo and state = 'approved';
create index on result_claims (profile_id);
create table result_name_requests (
  id uuid primary key default gen_random_uuid(), result_id text not null references results on delete cascade,
  profile_id uuid references profiles on delete cascade, note text check (length(note) <= 500), done boolean not null default false, created_at timestamptz not null default now()
);
create unique index one_open on result_name_requests (result_id) where not done;
-- Scans and photos for a moderator to read. The file is deleted when they're finished with it.
create table result_files (
  id uuid primary key default gen_random_uuid(), profile_id uuid not null references profiles on delete cascade,
  path text not null, state review_state not null default 'pending', created_at timestamptz not null default now()
);
-- Anyone who changed their name after being verified has their claims read by a moderator, so a name can't be borrowed to take a win.
create table archive_renamed (profile_id uuid primary key references profiles on delete cascade);

-- Helpers. These mirror src/lib/archive.ts, and tests/archive.test.ts runs both over the same examples.
create function archive_plain(t text) returns text language sql immutable set search_path = public as $$
  select trim(regexp_replace(regexp_replace(lower(regexp_replace(normalize(coalesce(t, ''), NFD), '[\u0300-\u036f]', '', 'g')), '[.''’]', '', 'g'), '[^a-z0-9]+', ' ', 'g')) $$;
create function archive_name_match(member text, stored text) returns boolean language plpgsql immutable set search_path = public as $$
declare m text[] := string_to_array(regexp_replace(archive_plain(member), ' (jr|sr|ii|iii|iv)$', ''), ' '); s text[]; one text;
begin
  if stored is null or coalesce(array_length(m, 1), 0) < 2 then return false; end if;
  foreach one in array regexp_split_to_array(stored, '\s*[,/&;]\s*|\s+and\s+', 'i') loop
    s := string_to_array(regexp_replace(archive_plain(one), ' (jr|sr|ii|iii|iv)$', ''), ' ');
    if coalesce(array_length(s, 1), 0) > 1 and s[array_length(s, 1)] = m[array_length(m, 1)]
      and (s[1] = m[1] or (least(length(s[1]), length(m[1])) = 1 and left(s[1], 1) = left(m[1], 1))) then return true; end if;
  end loop;
  return false;
end $$;
create function archive_mark(raw text, unit text) returns numeric language plpgsql immutable set search_path = public as $$
declare s text := trim(regexp_replace(regexp_replace(translate(lower(coalesce(raw, '')), '’′”″', '''''""'), '\(.*?\)', '', 'g'), ',(?=\d{3})', '', 'g')); m text[]; inches numeric;
begin
  if unit = 'time' then
    m := regexp_match(s, '^(?:(\d{1,2}):)?(\d{1,3}):(\d{2}(?:\.\d+)?) ?[hw]?$');
    if m is not null then
      if m[3]::numeric >= 60 or (m[1] is not null and m[2]::int > 59) then return null; end if;
      return coalesce(m[1], '0')::numeric * 3600 + m[2]::numeric * 60 + m[3]::numeric;
    end if;
    return (regexp_match(s, '^(\d+(?:\.\d+)?) ?(?:h|w|s|secs?|seconds?)?$'))[1]::numeric;
  elsif unit = 'distance' then
    m := regexp_match(s, '^(\d{1,3}) ?(?:-|''|ft\.?|feet|foot) ?-?(?:(\d{1,2}(?:\.\d+)?)(?: (\d)/(\d))?)? ?(?:"|''''|in\.?|inch(?:es)?)? ?w?$');
    if m is not null then
      inches := coalesce(m[2], '0')::numeric + case when m[3] is not null and m[4] <> '0' then m[3]::numeric / m[4]::numeric else 0 end;
      return case when inches < 12 then round((m[1]::numeric * 12 + inches) * 0.0254, 4) end;
    end if;
    return (regexp_match(s, '^(\d+(?:\.\d+)?) ?(?:h|w|m|met(?:er|re)s?)?$'))[1]::numeric;
  end if;
  return null;
end $$;
create function archive_shared(kind text, event text) returns boolean language sql immutable set search_path = public as
  $$ select kind = 'team' or coalesce(event, '') ~* 'relay|medley|doubles|duo|duet|ensemble|pair' $$;
create function archive_rule(act text, ev text) returns jsonb language sql stable set search_path = public as $$
  select r from archive_activities a, jsonb_array_elements(a.rules) with ordinality as x(r, n) where a.id = act and lower(ev) ~ (r->>'match') order by n limit 1 $$;
create function archive_fits(uid uuid, sch text, yr int) returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from profiles p join archive_schools s on s.id = sch where p.id = uid and (
    (yr between p.class_year - 4 and p.class_year and exists (select 1 from unnest(s.names) n where archive_plain(n) = archive_plain(p.school)))
    or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p.stops) = 'array' then p.stops else '[]' end) t
      where t->>'base' = s.base and t->>'from' ~ '^\d{4}$' and (t->>'from')::int <= yr and (coalesce(t->>'to', '') !~ '^\d{4}$' or (t->>'to')::int >= yr)))) $$;
create function archive_same_mark(act text, ev text, a text, b text) returns boolean language sql stable set search_path = public as $$
  select coalesce(archive_mark(a, archive_rule(act, ev)->>'unit') = archive_mark(b, archive_rule(act, ev)->>'unit'),
    archive_plain(regexp_replace(a, ' ?(pts?|points?)$', '', 'i')) = archive_plain(regexp_replace(b, ' ?(pts?|points?)$', '', 'i'))) $$;
create function archive_same_slot(x results, y results) returns boolean language sql immutable set search_path = public as $$
  select x.series is not distinct from y.series and x.activity = y.activity and x.year = y.year and x.kind = y.kind and x.division is not distinct from y.division
    and lower(x.event) is not distinct from lower(y.event) and x.place is not distinct from y.place $$;
create function archive_same_school(x results, y results) returns boolean language sql immutable set search_path = public as $$
  select x.school is not distinct from y.school and (x.school is not null or archive_plain(x.school_text) = archive_plain(y.school_text)) $$;
-- Already have it, perhaps with less detail. A hidden name counts as no name, so the answer can't be used to guess one.
create function archive_covers(have results, r results) returns boolean language sql stable set search_path = public as $$
  select archive_same_slot(have, r) and archive_same_school(have, r) and (r.mark is null or have.mark is null or archive_same_mark(r.activity, r.event, have.mark, r.mark))
    and (r.name is null or hn is null or archive_plain(hn) = archive_plain(r.name)) and (r.place is not null or r.name is null or hn is not null)
  from (select case when have.year <= extract(year from current_date) - 5 and not have.name_off then have.name end as hn) h $$;

-- The bot. Whatever it finds is shown to the moderator, and keeps the row from being approved by a second member.
create function archive_checks(r results) returns text[] language plpgsql stable set search_path = public as $$
declare out text[] := '{}'; rule jsonb := archive_rule(r.activity, r.event); v numeric; other results;
begin
  if not exists (select 1 from archive_activities where id = r.activity) then out := out || 'We don''t have this activity yet'::text; end if;
  if r.school is null and not exists (select 1 from results x where x.state = 'approved' and archive_same_school(x, r)) then out := out || 'Not a school we know'::text; end if;
  if rule is not null and r.mark is not null then
    v := archive_mark(r.mark, rule->>'unit');
    if v is null then out := out || ('Can''t read "' || r.mark || '" as a ' || (rule->>'unit'));
    elsif v < (rule->>'lo')::numeric or v > (rule->>'hi')::numeric then out := out || ('Not a possible mark: ' || r.mark); end if;
  end if;
  if r.series is null and rule is null then out := out || 'Not an event we keep records for'::text; end if;
  for other in select * from results x where x.state = 'approved' and x.id <> r.id and x.activity = r.activity and x.year = r.year and archive_same_slot(x, r) limit 20 loop
    if r.place is not null and not archive_same_school(other, r) then out := out || ('Another school is recorded here: ' || coalesce(other.school, other.school_text));
    elsif archive_same_school(other, r) and r.name is not null and (r.mark is null or other.mark is null or archive_same_mark(r.activity, r.event, r.mark, other.mark)) then out := out || ('Might be a repeat of ' || other.id); end if;
  end loop;
  return out;
end $$;

create function submit_results(rows jsonb, file_path text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); boss boolean := is_moderator(); j jsonb; r results; twin results; added int := 0; review int := 0; problems text[] := '{}'; n int := 0; stop text; checks text[];
begin
  if not is_verified() and not boss then raise exception 'Verify your account first'; end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 500 then raise exception 'Send up to 500 rows at a time'; end if;
  if not boss and (select count(*) from results where submitted_by = me and created_at > now() - interval '1 day') + jsonb_array_length(rows) > 1500 then raise exception 'That is a lot for one day. Send the rest tomorrow.'; end if;
  if file_path is not null then
    if file_path not like me::text || '/%' then raise exception 'That file is not in your folder'; end if;
    if not boss and (select count(*) from result_files where profile_id = me and created_at > now() - interval '1 day') >= 10 then raise exception 'Ten files a day is the limit'; end if;
    insert into result_files (profile_id, path) values (me, file_path); review := review + 1;
  end if;
  perform pg_advisory_xact_lock(hashtext('archive'));
  for j in select * from jsonb_array_elements(rows) loop
    n := n + 1; stop := null; r := null;
    begin
      r.series := j->>'series'; r.activity := j->>'activity'; r.year := (j->>'year')::int; r.kind := j->>'kind'; r.division := j->>'division'; r.event := nullif(trim(j->>'event'), ''); r.place := (j->>'place')::int;
      r.school := j->>'school'; r.school_text := case when r.school is null then nullif(trim(j->>'school_text'), '') end; r.name := nullif(trim(j->>'name'), ''); r.mark := nullif(trim(j->>'mark'), ''); r.note := nullif(trim(j->>'note'), ''); r.src := trim(coalesce(j->>'src', '')); r.id := '';
    exception when others then problems := problems || ('Row ' || n || ': check the year and place'); continue; end;
    stop := case when r.activity is null or r.kind is null then 'which activity?' when r.year is null or r.year not between 1946 and extract(year from current_date) then 'check the year'
      when r.school is null and r.school_text is null then 'which school?' when r.school is not null and not exists (select 1 from archive_schools where id = r.school) then 'not a school we know'
      when r.kind <> 'team' and r.event is null then 'which event?' when r.src = '' then 'where is this from?' when r.series is null and r.mark is null then 'a record needs a mark'
      when exists (select 1 from results x where x.state = 'approved' and x.activity = r.activity and x.year = r.year and archive_covers(x, r)) then 'already in the archive' end;
    if stop is null then
      select x.* into twin from results x where x.state = 'pending' and x.activity = r.activity and x.year = r.year and archive_same_slot(x, r) and archive_same_school(x, r) and archive_same_mark(r.activity, r.event, coalesce(x.mark, ''), coalesce(r.mark, ''))
        and archive_plain(x.name) = archive_plain(r.name) order by (x.submitted_by = me) desc nulls last limit 1;
      if twin.id is not null and twin.submitted_by = me and not boss then stop := 'you already sent this one'; end if;
    end if;
    if stop is not null then problems := problems || ('Row ' || n || ': ' || stop); continue; end if;
    checks := archive_checks(r);
    if twin.id is not null and (boss or (checks = '{}' and exists (select 1 from profiles where id = twin.submitted_by and verified = 'verified'))) then
      update results x set state = 'approved', confirmed_by = me, reviewed_by = case when boss then me end where x.id = twin.id; added := added + 1; continue;
    end if;
    if twin.id is not null then review := review + 1; continue; end if;  -- already waiting for a moderator
    begin
      insert into results (series, activity, year, kind, division, event, place, school, school_text, name, mark, note, src, state, checks, submitted_by, reviewed_by)
      values (r.series, r.activity, r.year, r.kind, r.division, r.event, r.place, r.school, r.school_text, r.name, r.mark, r.note, r.src, case when boss then 'approved' else 'pending' end::review_state, checks, me, case when boss then me end);
    exception when check_violation then problems := problems || ('Row ' || n || ': something here is too long or out of range'); continue; end;
    if boss then added := added + 1; else review := review + 1; end if;
  end loop;
  return jsonb_build_object('added', added, 'review', review, 'problems', to_jsonb(problems));
end $$;

create function claim_result(rid text) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r results; p profiles; c result_claims; solo boolean; good boolean;
begin
  if not is_verified() then raise exception 'Verify your account first'; end if;
  select * into r from results where id = rid and state = 'approved' for update;
  if r.id is null then raise exception 'That result is not in the archive'; end if;
  if (select count(*) from result_claims where profile_id = me and created_at > now() - interval '1 day') >= 20 then raise exception 'Twenty claims a day is the limit'; end if;
  select * into c from result_claims where result_id = rid and profile_id = me;
  if c.state = 'rejected' then raise exception 'A moderator already looked at this one. Write to them if it is wrong.'; end if;
  if c.id is not null then return case when c.state = 'approved' then 'yours' else 'review' end; end if;
  select * into p from profiles where id = me; solo := not archive_shared(r.kind, r.event);
  good := archive_name_match(p.full_name, r.name) and archive_fits(me, r.school, r.year) and not exists (select 1 from archive_renamed where profile_id = me)
    and not (solo and exists (select 1 from result_claims x where x.result_id = rid and x.state = 'approved'));
  insert into result_claims (result_id, profile_id, solo, state) values (rid, me, solo, case when good then 'approved' else 'pending' end::review_state);
  return case when good then 'yours' else 'review' end;
end $$;
-- A turned-down claim stays, so it can't be cleared and asked again.
create function unclaim_result(rid text) returns void language sql security definer set search_path = public as
  $$ delete from result_claims where result_id = rid and profile_id = auth.uid() and state <> 'rejected' $$;

-- Anyone can ask, signed in or not. It comes off at once when the person asking is the person named, otherwise a moderator looks.
create function hide_result_name(rid text, why text default null) returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r results;
begin
  select * into r from results where id = rid and state = 'approved' for update;
  if r.id is null then raise exception 'That result is not in the archive'; end if;
  if is_moderator() or (is_verified() and archive_name_match((select full_name from profiles where id = me), r.name) and exists (select 1 from result_claims where result_id = rid and profile_id = me and state = 'approved')) then
    update results set name = null, name_off = true where id = rid; delete from result_claims where result_id = rid and profile_id = me;
    update result_name_requests set done = true where result_id = rid; return 'off';
  end if;
  if (select count(*) from result_name_requests where not done and profile_id is not distinct from me) >= (case when me is null then 100 else 20 end) then raise exception 'There are a lot of requests waiting. Try again tomorrow.'; end if;
  insert into result_name_requests (result_id, profile_id, note) values (rid, me, why) on conflict do nothing;
  return 'asked';
end $$;

create function decide_result(rid text, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare r results;
begin
  if not is_moderator() then raise exception 'moderators only'; end if;
  perform pg_advisory_xact_lock(hashtext('archive'));
  select * into r from results where id = rid and state = 'pending';
  if r.id is null then raise exception 'already reviewed'; end if;
  if ok and exists (select 1 from results x where x.state = 'approved' and x.activity = r.activity and x.year = r.year and archive_covers(x, r)) then raise exception 'Already in the archive'; end if;
  update results set state = case when ok then 'approved' else 'rejected' end::review_state, reviewed_by = auth.uid() where id = rid;
end $$;
-- Approving a claim on a row someone else holds moves it to the new person. Works on settled claims too, so a mistake can be put right.
create function decide_claim(cid uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare c result_claims;
begin
  if not is_moderator() then raise exception 'moderators only'; end if;
  select * into c from result_claims where id = cid; if c.id is null then raise exception 'That claim was withdrawn'; end if;
  perform 1 from results where id = c.result_id for update;
  if ok and c.solo then update result_claims set state = 'rejected' where result_id = c.result_id and id <> cid and state = 'approved'; end if;
  update result_claims set state = case when ok then 'approved' else 'rejected' end::review_state where id = cid;
end $$;
create function decide_name(nid uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare n result_name_requests;
begin
  if not is_moderator() then raise exception 'moderators only'; end if;
  update result_name_requests set done = true where id = nid and not done returning * into n;
  if n.id is null then raise exception 'already reviewed'; end if;
  if ok then update results set name = null, name_off = true where id = n.result_id; delete from result_claims where result_id = n.result_id and profile_id = n.profile_id; end if;
end $$;
create function decide_result_file(fid uuid, ok boolean) returns text language plpgsql security definer set search_path = public as $$
declare p text;
begin
  if not is_moderator() then raise exception 'moderators only'; end if;
  update result_files set state = case when ok then 'approved' else 'rejected' end::review_state where id = fid and state = 'pending' returning path into p;
  if p is null then raise exception 'already reviewed'; end if;
  return p;  -- the app deletes this file straight away
end $$;

create function note_rename() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.verified = 'verified' and old.full_name <> 'New member' and archive_plain(old.full_name) <> archive_plain(new.full_name) then insert into archive_renamed values (new.id) on conflict do nothing; end if;
  return new;
end $$;
create trigger note_rename after update of full_name on profiles for each row execute function note_rename();

-- What everyone reads. Who holds a win comes through `directory`, so it can never show someone the directory wouldn't.
create view results_public with (security_barrier) as
  select r.id, r.series, r.activity, r.year, r.kind, r.division, r.event, r.place, r.school, r.school_text, r.mark, r.src, r.state,
    case when r.state <> 'approved' then r.name when r.name_off or k.minor then null when r.year <= extract(year from current_date) - 5 or (k.solo and k.claims is not null) then r.name end as name,
    -- Notes members type can name people too, so on recent rows they stay with the moderators.
    case when r.state <> 'approved' or r.submitted_by is null or r.year <= extract(year from current_date) - 5 then r.note end as note,
    coalesce(k.claims, '[]') as claims, case when k.solo then k.claims->0 end as claimed_by,
    coalesce(k.mine, false) as mine, k.mine_state as claim_state
  from results r left join lateral (
    select bool_and(c.solo) as solo, bool_or(c.state = 'approved' and coalesce(p.adult_on > current_date, true)) as minor, bool_or(c.profile_id = auth.uid() and c.state <> 'rejected') as mine,
      max(c.state::text) filter (where c.profile_id = auth.uid() and c.state <> 'rejected') as mine_state,
      jsonb_agg(jsonb_build_object('slug', d.slug, 'name', d.full_name) order by c.created_at) filter (where c.state = 'approved' and d.slug is not null) as claims
    from result_claims c join profiles p on p.id = c.profile_id left join directory d on d.slug = p.slug where c.result_id = r.id) k on true
  where r.state = 'approved' or (r.state = 'pending' and r.submitted_by = auth.uid());

-- The moderators' queue. Empty for everyone else.
create view archive_waiting with (security_barrier) as
  select w.*, r.series, r.activity, r.year, r.kind, r.division, r.event, r.place, r.school, r.school_text, r.name, r.mark, r.note, r.src, r.checks from (
    select 'result' as type, x.id as id, x.id as result_id, p.full_name as who, p.school as who_school, p.class_year as who_class, null as path, null as why, null as holder, x.created_at from results x left join profiles p on p.id = x.submitted_by where x.state = 'pending'
    union all select 'claim', c.id::text, c.result_id, p.full_name, p.school, p.class_year, null, null, case when c.solo then (select q.full_name from result_claims o join profiles q on q.id = o.profile_id where o.result_id = c.result_id and o.state = 'approved' limit 1) end, c.created_at from result_claims c join profiles p on p.id = c.profile_id where c.state = 'pending'
    union all select 'name', n.id::text, n.result_id, coalesce(p.full_name, 'Someone signed out'), p.school, p.class_year, null, n.note, null, n.created_at from result_name_requests n left join profiles p on p.id = n.profile_id where not n.done
    union all select 'file', f.id::text, null, p.full_name, p.school, p.class_year, f.path, null, null, f.created_at from result_files f join profiles p on p.id = f.profile_id where f.state = 'pending'
  ) w left join results r on r.id = w.result_id where is_moderator();

alter table archive_schools enable row level security; alter table archive_activities enable row level security; alter table results enable row level security;
alter table result_claims enable row level security; alter table result_name_requests enable row level security; alter table result_files enable row level security; alter table archive_renamed enable row level security;
revoke all on archive_schools, archive_activities, results, result_claims, result_name_requests, result_files, archive_renamed, results_public, archive_waiting from anon, authenticated;
grant select on results_public to anon, authenticated;
grant select on archive_waiting to authenticated;
revoke execute on function archive_plain(text), archive_name_match(text, text), archive_mark(text, text), archive_shared(text, text), archive_rule(text, text), archive_fits(uuid, text, int), archive_same_mark(text, text, text, text),
  archive_same_slot(results, results), archive_same_school(results, results), archive_covers(results, results), archive_checks(results), submit_results(jsonb, text), claim_result(text), unclaim_result(text), hide_result_name(text, text),
  decide_result(text, boolean), decide_claim(uuid, boolean), decide_name(uuid, boolean), decide_result_file(uuid, boolean), note_rename() from public, anon, authenticated;
grant execute on function submit_results(jsonb, text), claim_result(text), unclaim_result(text), decide_result(text, boolean), decide_claim(uuid, boolean), decide_name(uuid, boolean), decide_result_file(uuid, boolean) to authenticated;
grant execute on function hide_result_name(text, text) to anon, authenticated;
