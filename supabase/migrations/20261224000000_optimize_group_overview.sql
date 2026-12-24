-- 누적 집계에는 날짜 변환과 풀이 본문이 필요하지 않습니다.
-- 주간 칸과 대표 사진은 기존 (group_id, user_id, created_at) 인덱스로 좁힐 수 있는 범위만 읽습니다.
begin;

create or replace function public.get_group_overview(
  target_group_id uuid,
  target_week_start date default null
)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  today_kst date := private.study_date(now());
  current_week_start date := date_trunc('week', private.study_date(now()))::date;
  first_week_start date;
  week_start date;
  week_end date;
  today_start_at timestamptz := timezone('Asia/Seoul', today_kst + time '03:00');
  today_end_at timestamptz := timezone('Asia/Seoul', today_kst + 1 + time '03:00');
  week_start_at timestamptz;
  week_end_at timestamptz;
  group_record_kind text;
  result jsonb;
begin
  if not private.is_active_group_member(target_group_id) then
    raise exception '활성 그룹 멤버만 현황판을 볼 수 있습니다.' using errcode = '42501';
  end if;

  -- 그룹이 만들어진 주보다 이전과 아직 오지 않은 주는 볼 수 없습니다.
  select date_trunc('week', private.study_date(group_row.created_at))::date,
    group_row.record_kind
    into first_week_start, group_record_kind
  from public.groups group_row where group_row.id = target_group_id;
  first_week_start := least(coalesce(first_week_start, current_week_start), current_week_start);
  group_record_kind := coalesce(group_record_kind, 'NONE');

  -- 주 중간 날짜가 들어와도 그 주 월요일로 맞춥니다.
  week_start := date_trunc('week', coalesce(target_week_start, current_week_start))::date;
  week_start := greatest(least(week_start, current_week_start), first_week_start);
  week_end := week_start + 7;
  week_start_at := timezone('Asia/Seoul', week_start + time '03:00');
  week_end_at := timezone('Asia/Seoul', week_end + time '03:00');

  with members as (
    select member.user_id, member.role, member.goal_minutes, profile.display_name,
      profile.github_login, profile.bio
    from public.group_members member join public.profiles profile on profile.id = member.user_id
    where member.group_id = target_group_id and member.status = 'ACTIVE'
  ), totals as (
    -- 누적 기록은 전체를 세되, 날짜를 행마다 변환하거나 주간 상세값을 모으지 않습니다.
    select proof.user_id,
      count(*) filter (where proof.created_at >= today_start_at and proof.created_at < today_end_at
        and proof.verification_status not in ('REJECTED', 'CANCELING')) as today_submitted,
      count(*) filter (where proof.created_at >= week_start_at and proof.created_at < week_end_at
        and proof.verification_status in ('AUTO_APPROVED', 'MANUAL_REVIEWED', 'API_VERIFIED')) as week_approved,
      count(*) filter (where proof.verification_status in ('AUTO_APPROVED', 'MANUAL_REVIEWED', 'API_VERIFIED')) as total_approved,
      count(*) filter (where proof.verification_status = 'PENDING') as pending
    from public.proofs proof join members member on member.user_id = proof.user_id
    where proof.group_id = target_group_id and proof.created_at <= now()
      and proof.verification_status in ('AUTO_APPROVED', 'MANUAL_REVIEWED', 'API_VERIFIED', 'PENDING')
    group by proof.user_id
  ), weekly_records as (
    -- 날짜 범위를 먼저 적용해 주간 상세와 대표 사진이 같은 작은 집합을 사용합니다.
    select proof.id, proof.user_id, proof.verification_status, proof.record_minutes,
      proof.start_minutes, proof.created_at, proof.evidence_path is not null as has_photo,
      private.study_date(proof.created_at) as registered_date
    from public.proofs proof join members member on member.user_id = proof.user_id
    where proof.group_id = target_group_id
      and proof.created_at >= week_start_at and proof.created_at < week_end_at
      and proof.created_at <= now()
  ), daily as (
    select user_id, registered_date,
      count(*) filter (where verification_status in ('AUTO_APPROVED', 'MANUAL_REVIEWED', 'API_VERIFIED')) as approved,
      count(*) filter (where verification_status = 'PENDING') as pending,
      count(*) filter (where verification_status = 'REJECTED') as rejected,
      case group_record_kind
        when 'CLOCK' then min(record_minutes) filter (
          where verification_status not in ('REJECTED', 'CANCELING'))
        when 'DURATION' then sum(record_minutes) filter (
          where verification_status not in ('REJECTED', 'CANCELING'))
        else null
      end as record_minutes,
      case group_record_kind
        when 'DURATION' then min(start_minutes) filter (
          where verification_status not in ('REJECTED', 'CANCELING'))
        else null
      end as start_minutes
    from weekly_records
    group by user_id, registered_date
  ), featured_photos as (
    select distinct on (user_id) user_id, id, registered_date
    from weekly_records
    where has_photo and verification_status <> 'CANCELING'
    order by user_id, created_at, id
  )
  select jsonb_build_object(
    'today', today_kst, 'weekStart', week_start, 'weekEnd', week_start + 6,
    'currentWeekStart', current_week_start, 'firstWeekStart', first_week_start,
    'recordKind', group_record_kind,
    'days', (select jsonb_agg(week_start + day_number order by day_number) from generate_series(0, 6) as day_number),
    'members', coalesce(jsonb_agg(jsonb_build_object(
      'userId', member.user_id, 'displayName', member.display_name, 'role', member.role,
      'githubLogin', member.github_login, 'bio', member.bio,
      'goalMinutes', member.goal_minutes,
      'todaySubmitted', coalesce(totals.today_submitted, 0),
      'weekApproved', coalesce(totals.week_approved, 0),
      'totalApproved', coalesce(totals.total_approved, 0), 'pending', coalesce(totals.pending, 0),
      'featuredProofId', featured_photos.id, 'featuredDate', featured_photos.registered_date,
      'days', (select jsonb_agg(jsonb_build_object(
        'date', week_start + day_number,
        'approved', coalesce(daily.approved, 0), 'pending', coalesce(daily.pending, 0),
        'rejected', coalesce(daily.rejected, 0), 'recordMinutes', daily.record_minutes,
        'startMinutes', daily.start_minutes
      ) order by day_number) from generate_series(0, 6) as day_number
      left join daily on daily.user_id = member.user_id and daily.registered_date = week_start + day_number)
    ) order by coalesce(totals.week_approved, 0) desc,
      member.display_name, member.user_id), '[]'::jsonb)
  ) into result from members member
  left join totals on totals.user_id = member.user_id
  left join featured_photos on featured_photos.user_id = member.user_id;
  return result;
end;
$$;

revoke all on function public.get_group_overview(uuid, date) from public, anon, authenticated;
grant execute on function public.get_group_overview(uuid, date) to authenticated;

commit;
