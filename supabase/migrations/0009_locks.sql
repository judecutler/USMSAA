-- 1. A hidden name never answers a guess. Moderators still see it.
create or replace function fix_current(r jsonb, fld text) returns text language sql stable set search_path = public as $$
  select case when fld = 'levels' then (select nullif(string_agg(l, ',' order by n), '') from unnest(array['9','10','11','12','college','grad']) with ordinality x(l, n) where r->'levels' ? l)
    when fld = 'name' and r->>'fix_named' = 'false' and not is_moderator() then null else r->>fld end $$;
-- 2. A removed member hears nothing more and can't accept anyone.
create or replace function check_block() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from contact_mutes where connection_id = new.connection_id and how = 'blocked') then raise exception 'This conversation has ended.'; end if;
  if exists (select 1 from connections c join profiles p on p.id in (c.from_id, c.to_id) where c.id = new.connection_id and p.verified <> 'verified') then
    if auth.uid() is null then return null; end if; raise exception 'This conversation has ended.'; end if;
  return new;
end $$;
create function check_answer() returns trigger language plpgsql security definer set search_path = public as $$
begin if auth.uid() is not null and not is_verified() then raise exception 'Verify your account first'; end if; return new; end $$;
create trigger check_answer before update of state on connections for each row execute function check_answer();
-- 3. Who posted or reported, and who is a minor, can't be looked up by id.
revoke execute on function is_adult(uuid) from public, anon, authenticated;
revoke select on posts, scholarship_reports from anon, authenticated;
grant select (id, kind, base, title, body, year, source_url, state, created_at) on posts to anon, authenticated;
grant select (id, name, url, problem, detail, found_by, state, created_at) on scholarship_reports to anon, authenticated;
-- 4. A school address verifies one account, with five guesses, counted one at a time.
create function finish_school_code(uid uuid, mail text, mail_hash text, hash text) returns text language plpgsql security definer set search_path = public as $$
declare c email_codes;
begin
  update email_codes set tries = tries + 1 where profile_id = uid returning * into c;
  if c.profile_id is null or c.expires_at < now() or c.email <> mail then return 'That code has expired. Ask for a new one.'; end if;
  if c.tries > 5 then return 'Too many tries. Ask for a new code.'; end if;
  if c.code_hash <> hash then return 'That code doesn''t match.'; end if;
  if mail like '%@student.%' and exists (select 1 from profiles where id = uid and adult_on < current_date - interval '3 years') then
    return 'That birth date doesn''t fit a student address. Ask a moderator for help.'; end if;
  insert into used_school_emails values (mail_hash, uid) on conflict do nothing;
  if not exists (select 1 from used_school_emails where email_hash = mail_hash and profile_id = uid) then return 'That address has already verified another account.'; end if;
  update profiles set verified = 'verified', verified_by = 'dodea_email' where id = uid;
  delete from email_codes where profile_id = uid;
  return null;
end $$;
-- 5. Recent rows: what members typed stays with moderators until one of them has read it, even after the sender leaves.
alter table results add column by_member boolean not null default false;
update results set by_member = true where submitted_by is not null or confirmed_by is not null;
create function mark_by_member() returns trigger language plpgsql set search_path = public as $$ begin new.by_member := new.submitted_by is not null; return new; end $$;
create trigger mark_by_member before insert on results for each row execute function mark_by_member();
alter function archive_checks(results) rename to archive_checks_base;
create function archive_checks(r results) returns text[] language sql stable set search_path = public as $$
  select archive_checks_base(r) || case when r.event is not null and not exists (select 1 from results x where x.state = 'approved' and x.activity = r.activity and lower(x.event) = lower(r.event))
    then array['First time we''ve seen this event name'] else '{}'::text[] end $$;
-- A full stored name needs a full first name to claim it.
create or replace function archive_name_match(member text, stored text) returns boolean language plpgsql immutable set search_path = public as $$
declare m text[] := string_to_array(regexp_replace(archive_plain(member), ' (jr|sr|ii|iii|iv)$', ''), ' '); s text[]; one text;
begin
  if stored is null or coalesce(array_length(m, 1), 0) < 2 then return false; end if;
  foreach one in array regexp_split_to_array(stored, '\s*[,/&;]\s*|\s+and\s+', 'i') loop
    s := string_to_array(regexp_replace(archive_plain(one), ' (jr|sr|ii|iii|iv)$', ''), ' ');
    if coalesce(array_length(s, 1), 0) > 1 and s[array_length(s, 1)] = m[array_length(m, 1)]
      and (s[1] = m[1] or (length(s[1]) = 1 and s[1] = left(m[1], 1))) then return true; end if;
  end loop;
  return false;
end $$;
-- 6. Profile text that ends up in our emails and pages.
-- A verified member's new name waits in asked_name until a moderator accepts it. Until then the old one shows.
alter table profiles add column asked_name text;
alter table email_codes add column asked int not null default 1, add column asked_on date not null default current_date;
create function clean_profile() returns trigger language plpgsql security definer set search_path = public as $$
declare bad constant text := '[[:cntrl:]]+|https?://|www\.|\.(?=[a-z]{2,})'; j jsonb;
begin
  new.full_name := left(trim(regexp_replace(new.full_name, bad, ' ', 'gi')), 80); new.school := left(trim(regexp_replace(new.school, bad, ' ', 'gi')), 80);
  if new.photo_url !~ '^https://([a-z0-9-]+\.)*(googleusercontent|licdn)\.com/' then new.photo_url := null; end if;
  foreach j in array array[new.career, new.education, new.stops] loop
    if jsonb_typeof(j) <> 'array' or jsonb_path_exists(j, 'strict $[*] ? (@.type() != "object")') or jsonb_path_exists(j, 'strict $[*].* ? (@.type() == "object" || @.type() == "array")') then raise exception 'That list has the wrong shape.'; end if;
  end loop;
  if auth.uid() is not null and not is_moderator() and new.verified <> 'verified' then new.asked_name := null; end if;
  if tg_op = 'UPDATE' and auth.uid() is not null and not is_moderator() and old.verified = 'verified' then
    if old.full_name <> 'New member' and archive_plain(new.full_name) <> archive_plain(old.full_name) then
      new.asked_name := new.full_name; new.full_name := old.full_name;
    else new.asked_name := null; end if;
    if new.role = 'educator' and old.role <> 'educator' then raise exception 'Ask a moderator to list you as staff.'; end if;
  end if;
  return new;
end $$;
create trigger clean_profile before insert or update on profiles for each row execute function clean_profile();
-- 7. The LinkedIn choice holds in the directory too, and members under 18 aren't sent off the site.
create or replace view directory with (security_barrier) as
  select p.slug, p.full_name, p.role, p.photo_url, p.headline, p.bio, p.school, p.class_year, p.career, p.education, p.open_to, p.topics, p.visibility,
    case when coalesce((select c.linkedin_ok from contact_prefs c where c.profile_id = p.id), true) and (auth.uid() is null or exists (select 1 from profiles me where me.id = auth.uid() and me.adult_on <= current_date)) then p.linkedin end as linkedin,
    case when is_verified() then p.stops end as stops, case when is_verified() then p.fun_facts end as fun_facts, case when is_verified() then p.area end as area
  from profiles p where p.verified = 'verified' and p.adult_on <= current_date and (p.visibility = 'public' or is_verified());
-- 8. Members can't fill in the reviewer or the date on their own request, or slip a link into a correction.
revoke insert on verifications from authenticated; grant insert (profile_id, method, file_path, note, state) on verifications to authenticated;
alter table fixes add constraint no_links check (field not in ('amount', 'who', 'mark', 'event', 'name') or value !~* '[a-z0-9-]\.[a-z]{2,}') not valid;
revoke execute on function check_answer(), finish_school_code(uuid, text, text, text), mark_by_member(), archive_checks_base(results), archive_checks(results), clean_profile() from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function finish_school_code(uuid, text, text, text) to service_role; end if; end $$;
create or replace view results_public with (security_barrier) as
  select r.id, r.series, r.activity, r.year, r.kind, r.division, r.event, r.place, r.school, r.school_text, r.mark,
    case when r.state <> 'approved' or not r.by_member or r.reviewed_by is not null or r.year <= extract(year from current_date) - 5 then r.src else 'Sent in by members' end as src, r.state,
    case when r.state <> 'approved' then r.name when r.name_off or k.minor then null when r.year <= extract(year from current_date) - 5 or (k.solo and k.claims is not null) then r.name end as name,
    -- Notes members type can name people too, so on recent rows they stay with the moderators.
    case when r.state <> 'approved' or not r.by_member or r.year <= extract(year from current_date) - 5 then r.note end as note,
    coalesce(k.claims, '[]') as claims, case when k.solo then k.claims->0 end as claimed_by,
    coalesce(k.mine, false) as mine, k.mine_state as claim_state
  from results r left join lateral (
    select bool_and(c.solo) as solo, bool_or(c.state = 'approved' and coalesce(p.adult_on > current_date, true)) as minor, bool_or(c.profile_id = auth.uid() and c.state <> 'rejected') as mine,
      max(c.state::text) filter (where c.profile_id = auth.uid() and c.state <> 'rejected') as mine_state,
      jsonb_agg(jsonb_build_object('slug', d.slug, 'name', d.full_name) order by c.created_at) filter (where c.state = 'approved' and d.slug is not null) as claims
    from result_claims c join profiles p on p.id = c.profile_id left join directory d on d.slug = p.slug where c.result_id = r.id) k on true
  where r.state = 'approved' or (r.state = 'pending' and r.submitted_by = auth.uid());
