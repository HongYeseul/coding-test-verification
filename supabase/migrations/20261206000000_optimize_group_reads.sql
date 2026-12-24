begin;

create or replace function public.get_group_directory()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with week as (
    select date_trunc('week', today)::date as start, today
    from (select private.study_date(now()) as today) study
  ), entries as (
    select id, name, slug, is_public
    from public.groups
    order by created_at desc
    limit 100
  ), active_members as (
    select member.group_id, member.user_id
    from public.group_members member
    join entries on entries.id = member.group_id
    where member.status = 'ACTIVE'
  ), member_counts as (
    select group_id, count(*) as member_count
    from active_members
    group by group_id
  ), proof_counts as (
    -- 비공개 기록과 지난 기록은 누적에만 포함합니다. 주간 경계는 한국시간 새벽 3시입니다.
    select proof.group_id,
      case when entries.is_public
        and proof.created_at >= timezone('Asia/Seoul', week.start + time '03:00')
        and proof.created_at < timezone('Asia/Seoul', week.start + 7 + time '03:00')
        then private.study_date(proof.created_at) - week.start
      end as day_number,
      count(*) as approved
    from public.proofs proof
    join entries on entries.id = proof.group_id
    cross join week
    where proof.verification_status in ('AUTO_APPROVED', 'MANUAL_REVIEWED', 'API_VERIFIED')
    group by proof.group_id, day_number
  ), group_rows as (
    select entries.*, coalesce(member_counts.member_count, 0) as member_count
    from entries
    left join member_counts on member_counts.group_id = entries.id
  )
  select jsonb_build_object(
    'today', week.today,
    'weekStart', week.start,
    'totalMembers', (select count(distinct user_id) from active_members),
    'totalApproved', (select coalesce(sum(approved), 0) from proof_counts),
    'groups', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'name', study_group.name,
          'slug', study_group.slug,
          'isPublic', study_group.is_public,
          'memberCount', study_group.member_count,
          'weekApproved', weekly.approved,
          'days', weekly.days
        )
        order by study_group.is_public desc, study_group.member_count desc, study_group.name
      )
      from group_rows study_group
      left join lateral (
        select
          coalesce(sum(proof_counts.approved), 0) as approved,
          jsonb_agg(
            jsonb_build_object(
              'date', week.start + series.day_number,
              'approved', coalesce(proof_counts.approved, 0)
            )
            order by series.day_number
          ) as days
        from generate_series(0, 6) as series(day_number)
        left join proof_counts on proof_counts.group_id = study_group.id
          and proof_counts.day_number = series.day_number
      ) weekly on study_group.is_public
    ), '[]'::jsonb)
  )
  from week;
$$;

-- 조회마다 내 활성 그룹을 한 번 구해 도장 행에 적용합니다.
alter policy proofs_select_member on public.proofs
using (
  group_id in (
    select member.group_id
    from public.group_members member
    where member.user_id = (select auth.uid())
      and member.status = 'ACTIVE'
  )
);

commit;
