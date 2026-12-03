begin;

create table public.profile_stamps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  request_key uuid,
  kind text not null check (kind in ('CODING', 'CLOCK', 'DURATION', 'GENERAL')),
  title text,
  problem_url text check (problem_url is null or (problem_url like 'https://%' and char_length(problem_url) <= 500)),
  solution_code text check (solution_code is null or char_length(solution_code) between 1 and 20000),
  created_at timestamptz not null default now(),
  study_day date not null default private.study_date(now()),
  unique (user_id, request_key),
  unique (id, user_id),
  check (request_key is null or (
    kind = 'CODING' and title is not null and char_length(title) between 1 and 160
    and problem_url is not null and solution_code is not null
  ))
);

create index profile_stamps_user_day_idx
  on public.profile_stamps (user_id, study_day, created_at desc, id);

alter table public.profile_stamps enable row level security;
revoke all on public.profile_stamps from public, anon, authenticated;
grant select, insert (user_id, request_key, kind, title, problem_url, solution_code)
  on public.profile_stamps to authenticated;

create policy profile_stamps_select_owner on public.profile_stamps
  for select to authenticated using (user_id = (select auth.uid()));
create policy profile_stamps_insert_owner on public.profile_stamps
  for insert to authenticated with check (user_id = (select auth.uid()) and request_key is not null);

alter table public.proofs add column profile_stamp_id uuid;
alter table public.proofs add constraint proofs_profile_stamp_owner_fk
  foreign key (profile_stamp_id, user_id) references public.profile_stamps (id, user_id) on delete cascade;
create unique index proofs_profile_stamp_group_idx
  on public.proofs (profile_stamp_id, group_id) where profile_stamp_id is not null;

create function private.profile_stamp_kind(proof public.proofs, study_group public.groups)
returns text language sql immutable set search_path = '' as $$
  select case
    when proof.start_minutes is not null then 'DURATION'
    when proof.problem_url is not null or proof.solution_code is not null then 'CODING'
    when study_group.record_kind <> 'NONE' then study_group.record_kind
    when study_group.is_coding_study then 'CODING'
    else 'GENERAL'
  end;
$$;
revoke all on function private.profile_stamp_kind(public.proofs, public.groups) from public, anon, authenticated;

-- 기존 기록의 ID와 날짜를 개인 활동에 사용합니다.
insert into public.profile_stamps (id, user_id, kind, title, problem_url, solution_code, created_at, study_day)
select proof.id, proof.user_id, private.profile_stamp_kind(proof, study_group),
  proof.problem_title, proof.problem_url, proof.solution_code, proof.created_at, private.study_date(proof.created_at)
from public.proofs proof
join public.groups study_group on study_group.id = proof.group_id
where proof.verification_status <> 'CANCELING';

-- 기존 웹 양식과 이전 확장에서 남긴 그룹 기록도 개인 활동에 한 번 들어갑니다.
create function private.sync_group_proof_to_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.profile_stamp_id is not null then return new; end if;

  if new.verification_status = 'CANCELING' then
    delete from public.profile_stamps where id = new.id and user_id = new.user_id;
  elsif tg_op = 'INSERT' then
    insert into public.profile_stamps (id, user_id, kind, title, problem_url, solution_code, created_at, study_day)
    select new.id, new.user_id, private.profile_stamp_kind(new, study_group),
      new.problem_title, new.problem_url, new.solution_code, new.created_at, private.study_date(new.created_at)
    from public.groups study_group where study_group.id = new.group_id;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_group_proof_to_profile() from public, anon, authenticated;
create trigger profile_stamp_sync
after insert or update of verification_status on public.proofs
for each row execute function private.sync_group_proof_to_profile();

alter table public.groups alter column auto_approve set default true;

create function public.create_coding_profile_stamp(
  target_key uuid,
  target_title text,
  target_url text,
  target_code text
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  member_id uuid := (select auth.uid());
  stamp_id uuid;
  seoul_time timestamp := now() at time zone 'Asia/Seoul';
  clock_minutes integer := extract(hour from seoul_time)::integer * 60 + extract(minute from seoul_time)::integer;
begin
  if member_id is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;

  insert into public.profile_stamps (user_id, request_key, kind, title, problem_url, solution_code)
  values (member_id, target_key, 'CODING', target_title, target_url, target_code)
  on conflict (user_id, request_key) do nothing
  returning id into stamp_id;

  if stamp_id is null then
    select stamp.id into strict stamp_id from public.profile_stamps stamp
    where stamp.user_id = member_id and stamp.request_key = target_key;
  else
    insert into public.proofs (
      profile_stamp_id, group_id, user_id, problem_key, problem_title, problem_url,
      solution_code, record_minutes, verification_status, accepted_at
    )
    select stamp_id, study_group.id, member_id, 'profile:' || stamp_id::text,
      target_title, target_url, target_code,
      case when study_group.record_kind = 'CLOCK' then clock_minutes end,
      case when study_group.auto_approve then 'AUTO_APPROVED' else 'PENDING' end, now()
    from public.groups study_group
    join public.group_members membership on membership.group_id = study_group.id
    where membership.user_id = member_id and membership.status = 'ACTIVE'
      and study_group.is_coding_study and study_group.record_kind in ('NONE', 'CLOCK')
    order by study_group.id;
  end if;

  return (
    select jsonb_build_object(
      'groupCount', count(*),
      'pendingCount', count(*) filter (where proof.verification_status = 'PENDING')
    )
    from public.proofs proof where proof.profile_stamp_id = stamp_id
  );
end;
$$;
revoke all on function public.create_coding_profile_stamp(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.create_coding_profile_stamp(uuid, text, text, text) to authenticated;

create function public.get_profile_stamp_days(target_year integer)
returns table (study_day date, stamp_count integer)
language sql stable security invoker set search_path = '' as $$
  select stamp.study_day, count(*)::integer
  from public.profile_stamps stamp
  where stamp.user_id = (select auth.uid())
    and stamp.study_day >= make_date(target_year, 1, 1)
    and stamp.study_day < make_date(target_year + 1, 1, 1)
  group by stamp.study_day;
$$;
revoke all on function public.get_profile_stamp_days(integer) from public, anon, authenticated;
grant execute on function public.get_profile_stamp_days(integer) to authenticated;

commit;
