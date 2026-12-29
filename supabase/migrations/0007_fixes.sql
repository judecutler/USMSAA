-- Member corrections, and pictures for news stories.
--
-- The rules, in one place (src/lib/corrections.ts says the same for the preview, and the tests hold the two together):
--   1. Three separate verified members giving the same value within 30 days change it. Two are enough when our bot reads the program's
--      own page and finds the new value there and not the old one. If it finds the old one instead, a moderator decides.
--   2. A vote counts once its owner has been verified for a week. One vote per person per field, ten suggestions a day.
--      Accounts that share a voucher, or were made within an hour of each other, count as one person. If enough accounts agree but too
--      few of them are separate people, a moderator looks instead.
--   3. A link never changes without a moderator: that is how someone would plant a fake application page.
--   4. A value changed and changed back within 14 days, or one a moderator turned down in the last 30, waits for a moderator.
--   5. Every change is logged and can be undone by a moderator. The undo is logged too.
--   6. Nobody reads or writes these tables directly. Members see counts, never who voted.

alter table news add column image text check (image ~ '^https://' and length(image) <= 1000), add column image_at timestamptz;

-- When someone was verified. Set here and nowhere else, so an account can't make itself look older.
alter table profiles add column verified_at timestamptz;
update profiles set verified_at = created_at where verified = 'verified';
create function stamp_verified() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then new.created_at := case when tg_op = 'UPDATE' then old.created_at else now() end; end if;
  if tg_op = 'UPDATE' and auth.uid() is not null then new.verified_at := old.verified_at; end if;
  if new.verified <> 'verified' then new.verified_at := null;
  elsif tg_op = 'INSERT' or old.verified <> 'verified' then new.verified_at := now(); end if;
  return new;
end $$;
create trigger stamp_verified before insert or update on profiles for each row execute function stamp_verified(); -- runs after guard_profile, by name

create table fixes (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('scholarship', 'result')), target text not null, field text not null, value text not null, label text not null,
  state text not null default 'open' check (state in ('open', 'review', 'applied', 'rejected')),
  bot text check (bot in ('agrees', 'disagrees', 'unsure')), bot_at timestamptz,
  created_at timestamptz not null default now(), decided_at timestamptz, decided_by uuid references profiles on delete set null
);
create unique index one_open_fix on fixes (kind, target, field, value) where state in ('open', 'review');
create table fix_votes (
  fix_id uuid not null references fixes on delete cascade, voter uuid not null references profiles on delete cascade,
  source text check (source ~ '^https?://' and length(source) <= 500), withdrawn boolean not null default false,
  at timestamptz not null default now(), primary key (fix_id, voter)
);
create table fix_changes (
  id uuid primary key default gen_random_uuid(), fix_id uuid references fixes on delete set null,
  kind text not null, target text not null, field text not null, label text not null, before text, after text,
  by text not null check (by in ('members', 'bot', 'moderator')), actor uuid references profiles on delete set null,
  votes int not null default 0, bot text, at timestamptz not null default clock_timestamp(), undone_at timestamptz
);
create index on fix_changes (kind, target, field);
alter table fixes enable row level security; alter table fix_votes enable row level security; alter table fix_changes enable row level security;
revoke all on fixes, fix_votes, fix_changes from anon, authenticated;

-- Reading and writing one field ---------------------------------------------------------------------
-- The results table belongs to the archive, so it is only touched through dynamic SQL and only once it exists.
-- fix_claimed and fix_named (may everyone see the name?) follow the archive's own privacy rules: five years, not taken off, not a minor's.
create function fix_row(k text, tid text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb; claimed boolean := false; minor boolean := false;
begin
  if k = 'scholarship' then select to_jsonb(s) into r from scholarships s where id = tid;
  elsif k = 'result' and to_regclass('public.results') is not null then
    execute 'select to_jsonb(r) from results r where id::text = $1 and state::text = ''approved''' into r using tid;
    if r is not null and to_regclass('public.result_claims') is not null then
      execute 'select count(*) > 0, coalesce(bool_or(coalesce(p.adult_on > current_date, true)), false) from result_claims c join profiles p on p.id = c.profile_id where c.result_id = $1 and c.state = ''approved''' into claimed, minor using tid; end if;
    r := r || jsonb_build_object('fix_claimed', claimed, 'fix_named', (r->>'year')::int <= extract(year from now()) - 5 and not minor and not coalesce((r->>'name_off')::boolean, false));
  end if;
  return r;
end $$;
create function fix_current(r jsonb, fld text) returns text language sql immutable set search_path = public as $$
  select case when fld = 'levels' then (select nullif(string_agg(l, ',' order by n), '') from unnest(array['9','10','11','12','college','grad']) with ordinality x(l, n) where r->'levels' ? l)
    else r->>fld end $$;
create function fix_write(k text, tid text, fld text, val text) returns void language plpgsql security definer set search_path = public as $$
begin
  if k = 'scholarship' then
    if fld = 'deadline' then update scholarships set deadline = val::date where id = tid;
    elsif fld = 'levels' then update scholarships set levels = coalesce(string_to_array(val, ','), '{}') where id = tid;
    elsif fld in ('amount', 'who', 'overseas', 'url') then execute format('update scholarships set %I = $1 where id = $2', fld) using val, tid;
    else raise exception 'That can’t be corrected here.'; end if;
    update scholarships set checked_at = current_date where id = tid;
  elsif fld in ('year', 'place') then execute format('update results set %I = $1::int where id::text = $2', fld) using val, tid;
  elsif fld in ('mark', 'event', 'name', 'school') then execute format('update results set %I = $1 where id::text = $2', fld) using val, tid;
  else raise exception 'That can’t be corrected here.'; end if;
end $$;
-- Checks a value and gives its one spelling. The site tidies what people type first; this is what a direct call can't get around.
create function fix_value(k text, fld text, raw text) returns text language plpgsql stable set search_path = public as $$
declare v text := trim(regexp_replace(normalize(coalesce(raw, '')), '\s+', ' ', 'g')); d date; l text[];
begin
  if not coalesce(case k when 'scholarship' then fld in ('deadline','amount','who','levels','overseas','url') when 'result' then fld in ('mark','year','place','event','name','school') end, false) then raise exception 'That can’t be corrected here.'; end if;
  if v = '' then raise exception 'Type what it should say.'; end if;
  if fld = 'deadline' then
    begin if v !~ '^\d{4}-\d\d-\d\d$' then raise exception 'x'; end if; d := v::date; exception when others then raise exception 'Pick a full date.'; end;
    if d not between current_date - interval '2 years' and current_date + interval '2 years' then raise exception 'Pick a date within two years of today.'; end if;
    return to_char(d, 'YYYY-MM-DD');
  elsif fld = 'levels' then
    l := regexp_split_to_array(lower(v), '\s*,\s*');
    if not l <@ array['9','10','11','12','college','grad'] then raise exception 'Pick at least one year.'; end if;
    return fix_current(jsonb_build_object('levels', to_jsonb(l)), 'levels');
  elsif fld = 'overseas' then if v not in ('yes','some','unclear','no') then raise exception 'Pick one of the four answers.'; end if;
  elsif fld = 'url' then if v !~ '^https://[^\s/]+\.[^\s]+$' or length(v) > 500 then raise exception 'Paste the full link, starting with https://'; end if;
  elsif fld = 'year' then if v !~ '^\d{4}$' or v::int not between 1946 and extract(year from now())::int then raise exception 'Type a year from 1946 to %.', extract(year from now())::int; end if;
  elsif fld = 'place' then if v !~ '^[1-9]\d{0,2}$' or v::int > 500 then raise exception 'Type the place as a number.'; end if;
  elsif fld = 'school' then if v !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(v) > 80 then raise exception 'Pick a school from the list.'; end if;
  else
    if length(v) > (case fld when 'amount' then 120 when 'who' then 300 when 'mark' then 40 else 80 end) then raise exception 'That’s too long.'; end if;
    if v ~* '://|www\.|@|[a-z0-9-]\.(com|org|net|info|io|co|me|ru|cn|xyz|link|site|online|top|app|gov|edu|mil)(?![a-z])' then raise exception 'Leave out links and email addresses.'; end if;
    if fld = 'name' and v !~ '^[[:alpha:]][[:alpha:].,''’ -]+$' then raise exception 'Type the name in letters.'; end if;
  end if;
  return v;
end $$;

-- Deciding -------------------------------------------------------------------------------------------
-- Everyone who vouched for this account. Empty when there are no vouches.
create function fix_vouchers(uid uuid) returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare v uuid[];
begin
  if to_regclass('public.vouches') is not null then execute 'select array_agg(voucher) from vouches where requester = $1 and state = ''yes''' into v using uid; end if;
  return coalesce(v, '{}');
end $$;
-- accounts: how many votes count. people: how many separate people that is, where everyone who can be reached through a tie is one.
create function fix_tally(fid uuid, out accounts int, out people int) language sql stable security definer set search_path = public as $$
  with recursive v as materialized (select p.id, p.created_at, fix_vouchers(p.id) as by from fix_votes x join profiles p on p.id = x.voter
      where x.fix_id = fid and not x.withdrawn and x.at >= now() - interval '30 days' and p.verified = 'verified' and p.verified_at <= now() - interval '7 days'),
    reach(a, b) as (select id, id from v union
      select r.a, y.id from reach r join v x on x.id = r.b join v y on y.id <> x.id and (abs(extract(epoch from x.created_at - y.created_at)) <= 3600 or x.by && y.by))
  select (select count(*)::int from v), (select count(distinct first)::int from (select min(b::text) as first from reach group by a) g) $$;
-- A results row names a real person: a different name, or an earlier year that would make a hidden name public, needs someone to look.
create function fix_delicate(k text, r jsonb, fld text, val text) returns boolean language sql stable set search_path = public as $$
  select case when k <> 'result' then false
    when fld = 'name' then r->>'name' is null or (r->>'fix_claimed')::boolean or not (r->>'fix_named')::boolean
      or not exists (select 1 from regexp_split_to_table(lower(r->>'name'), '[^[:alpha:]]+') a join regexp_split_to_table(lower(val), '[^[:alpha:]]+') b on a = b where length(a) > 1)
    when fld = 'year' then r->>'name' is not null and val::int < (r->>'year')::int else false end $$;
create function fix_held(f fixes, r jsonb) returns boolean language sql stable security definer set search_path = public as $$
  select f.field = 'url' or f.bot is not distinct from 'disagrees' or fix_delicate(f.kind, r, f.field, f.value)
    or exists (select 1 from fixes o where (o.kind, o.target, o.field, o.value) = (f.kind, f.target, f.field, f.value) and o.state = 'rejected' and o.decided_by is not null and o.decided_at > now() - interval '30 days')
    or exists (select 1 from fix_changes a join fix_changes b on (b.kind, b.target, b.field) = (a.kind, a.target, a.field) and b.at > a.at and b.at <= a.at + interval '14 days'
      and b.after is not distinct from a.before and b.before is not distinct from a.after where (a.kind, a.target, a.field) = (f.kind, f.target, f.field)) $$;
create function fix_apply(f fixes, who text, n int) returns void language plpgsql security definer set search_path = public as $$
declare cur text := fix_current(fix_row(f.kind, f.target), f.field);
begin
  perform fix_write(f.kind, f.target, f.field, f.value);
  insert into fix_changes (fix_id, kind, target, field, label, before, after, by, actor, votes, bot) values (f.id, f.kind, f.target, f.field, f.label, cur, f.value, who, case when who = 'moderator' then auth.uid() end, n, f.bot);
  update fixes set state = 'applied', decided_at = now(), decided_by = case when who = 'moderator' then auth.uid() end where id = f.id;
  -- What the bot said about other suggestions was a comparison with the old value.
  update fixes set bot = null, bot_at = null where (kind, target, field) = (f.kind, f.target, f.field) and state in ('open', 'review');
end $$;
-- One change at a time per field, so two last votes at the same moment can't both apply.
create function fix_lock(k text, tid text, fld text) returns void language sql set search_path = public as $$ select pg_advisory_xact_lock(hashtextextended(k || '/' || tid || '/' || fld, 7)) $$;
create function settle_fix(fid uuid) returns void language plpgsql security definer set search_path = public as $$
declare f fixes; r jsonb; n int; everyone int; need int;
begin
  select * into f from fixes where id = fid; if f.id is null then return; end if;
  perform fix_lock(f.kind, f.target, f.field);
  select * into f from fixes where id = fid; if f.state not in ('open', 'review') then return; end if;
  r := fix_row(f.kind, f.target);
  if r is null or fix_current(r, f.field) is not distinct from f.value then update fixes set state = 'rejected', decided_at = now() where id = fid; return; end if;
  select accounts, people into everyone, n from fix_tally(fid); need := case when f.bot = 'agrees' then 2 else 3 end;
  if fix_held(f, r) then update fixes set state = case when n > 0 then 'review' else 'open' end where id = fid;
  elsif n >= need then perform fix_apply(f, case when n < 3 then 'bot' else 'members' end, n);
  elsif everyone >= need then update fixes set state = 'review' where id = fid;
  else update fixes set state = 'open' where id = fid; end if;
end $$;
create function settle_fixes() returns void language plpgsql security definer set search_path = public as $$
declare i uuid; begin for i in select id from fixes where state in ('open', 'review') order by created_at loop perform settle_fix(i); end loop; end $$;
create function record_fix_check(fid uuid, says text) returns void language plpgsql security definer set search_path = public as $$
begin update fixes set bot = says, bot_at = now() where id = fid and state in ('open', 'review'); perform settle_fix(fid); end $$;

-- What members and moderators call ------------------------------------------------------------------
create function fix_json(f fixes) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('fid', f.id, 'kind', f.kind, 'id', f.target, 'field', f.field, 'value', f.value, 'votes', (select people from fix_tally(f.id)), 'need', case when f.bot = 'agrees' then 2 else 3 end,
    'mine', exists (select 1 from fix_votes where fix_id = f.id and voter = auth.uid() and not withdrawn), 'state', f.state, 'bot', f.bot) $$;
create function suggest_fix(k text, tid text, fld text, val text, src text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare v text; r jsonb; f fixes; old uuid[]; i uuid;
begin
  if not is_verified() then raise exception 'Verify your account first'; end if;
  perform fix_lock('member', auth.uid()::text, ''); v := fix_value(k, fld, val); perform fix_lock(k, tid, fld);
  r := fix_row(k, tid); if r is null then raise exception 'Not found'; end if;
  with gone as (update fix_votes x set withdrawn = true from fixes o where o.id = x.fix_id and x.voter = auth.uid() and not x.withdrawn
    and (o.kind, o.target, o.field) = (k, tid, fld) and o.state in ('open', 'review') and o.value <> v returning o.id) select array_agg(id) into old from gone;
  foreach i in array coalesce(old, '{}') loop perform settle_fix(i); end loop;
  -- Giving the present value takes your suggestion back. A hidden name gets no such answer, or a guess could be confirmed.
  if fix_current(r, fld) is not distinct from v and (fld <> 'name' or is_moderator() or coalesce((r->>'fix_named')::boolean, false)) then
    if old is null then raise exception 'That’s what it says now.'; end if;
    return jsonb_build_object('kind', k, 'id', tid, 'field', fld, 'value', v, 'votes', 0, 'need', 3, 'mine', false, 'state', 'rejected', 'bot', null);
  end if;
  select * into f from fixes where (kind, target, field, value) = (k, tid, fld, v) and state in ('open', 'review');
  if (select count(*) from fix_votes where voter = auth.uid() and at > now() - interval '1 day' and fix_id is distinct from f.id) >= 10 then raise exception 'That’s ten suggestions today. Come back tomorrow.'; end if;
  if f.id is null then
    insert into fixes (kind, target, field, value, label) values (k, tid, fld, v, coalesce(r->>'name', '')) returning * into f;
    if k = 'result' then update fixes set label = concat_ws(' ', r->>'year', case r->>'series' when 'far-east' then 'Far East' when 'euros' then 'Euros' end, replace(r->>'activity', '-', ' ')) || coalesce(', ' || (r->>'event'), '') where id = f.id; end if;
  end if;
  insert into fix_votes (fix_id, voter, source) values (f.id, auth.uid(), case when src ~ '^https?://' and length(src) <= 500 then src end)
    on conflict (fix_id, voter) do update set withdrawn = false, at = now(), source = coalesce(excluded.source, fix_votes.source);
  perform settle_fix(f.id); select * into f from fixes where id = f.id;
  return fix_json(f);
end $$;
-- Free text and names wait on the verified side until they are applied. A name on a recent result could be a minor's, so only moderators see it.
create function fix_shown(k text, tid text, fld text) returns boolean language sql stable security definer set search_path = public as $$
  select fld <> 'name' or is_moderator() or coalesce((fix_row(k, tid)->>'fix_named')::boolean, false) $$;
create function list_fixes() returns setof jsonb language sql stable security definer set search_path = public as $$
  select j from (select fix_json(f) j from fixes f where f.state in ('open', 'review') and fix_shown(f.kind, f.target, f.field)
    and (is_verified() or is_moderator() or f.field in ('deadline', 'levels', 'overseas', 'year', 'place'))) x where (j->>'votes')::int > 0 or (j->>'mine')::boolean $$;
create function list_changes() returns setof jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'kind', kind, 'target', target, 'label', label, 'field', field, 'before', before, 'after', after, 'by', by, 'votes', votes, 'at', at, 'undone', undone_at is not null)
  from fix_changes where fix_shown(kind, target, field) order by at desc limit 200 $$;
create function fix_queue() returns setof jsonb language sql stable security definer set search_path = public as $$
  select fix_json(f) || jsonb_build_object('label', f.label, 'now', fix_current(fix_row(f.kind, f.target), f.field), 'link', case when f.kind = 'scholarship' then fix_row(f.kind, f.target)->>'url' end,
    'sources', (select jsonb_agg(distinct source) from fix_votes where fix_id = f.id and source is not null and not withdrawn))
  from fixes f where f.state = 'review' and is_moderator() order by f.created_at $$;
create function decide_fix(fid uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare f fixes;
begin
  if not is_moderator() then raise exception 'moderators only'; end if;
  select * into f from fixes where id = fid; perform fix_lock(f.kind, f.target, f.field);
  select * into f from fixes where id = fid and state in ('open', 'review'); if f.id is null then raise exception 'already reviewed'; end if;
  if fix_row(f.kind, f.target) is null then raise exception 'Not found'; end if;
  if ok then perform fix_apply(f, 'moderator', (select people from fix_tally(fid))); else update fixes set state = 'rejected', decided_at = now(), decided_by = auth.uid() where id = fid; end if;
end $$;
create function undo_change(cid uuid) returns void language plpgsql security definer set search_path = public as $$
declare c fix_changes; r jsonb;
begin
  if not is_moderator() then raise exception 'moderators only'; end if;
  select * into c from fix_changes where id = cid; if c.id is null then raise exception 'Not found'; end if;
  perform fix_lock(c.kind, c.target, c.field);
  select * into c from fix_changes where id = cid; if c.undone_at is not null then raise exception 'already undone'; end if;
  r := fix_row(c.kind, c.target);
  if r is null or fix_current(r, c.field) is distinct from c.after then raise exception 'This has changed again since. Undo the latest change first.'; end if;
  perform fix_write(c.kind, c.target, c.field, c.before);
  update fix_changes set undone_at = now() where id = cid;
  insert into fix_changes (kind, target, field, label, before, after, by, actor) values (c.kind, c.target, c.field, c.label, c.after, c.before, 'moderator', auth.uid());
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('stamp_verified','fix_row','fix_current','fix_write','fix_value','fix_vouchers','fix_tally','fix_delicate','fix_held','fix_apply','fix_lock',
    'settle_fix','settle_fixes','record_fix_check','fix_json','suggest_fix','fix_shown','list_fixes','list_changes','fix_queue','decide_fix','undo_change') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f); end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function record_fix_check(uuid, text), settle_fixes() to service_role; grant all on fixes, fix_votes, fix_changes to service_role; end if;
end $$;
grant execute on function list_fixes(), list_changes() to anon, authenticated;
grant execute on function suggest_fix(text, text, text, text, text), fix_queue(), decide_fix(uuid, boolean), undo_change(uuid) to authenticated;
