begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000301', 'stamp-owner@example.invalid'),
  ('00000000-0000-4000-8000-000000000302', 'stamp-reviewer@example.invalid'),
  ('00000000-0000-4000-8000-000000000303', 'stamp-outsider@example.invalid');

insert into public.groups (id, name, slug, owner_id, is_coding_study) values
  ('00000000-0000-4000-8000-000000000311', '자동 인정', 'stamp-auto', '00000000-0000-4000-8000-000000000302', true),
  ('00000000-0000-4000-8000-000000000312', '검수 대기', 'stamp-manual', '00000000-0000-4000-8000-000000000302', true),
  ('00000000-0000-4000-8000-000000000313', '가입 대기', 'stamp-joining', '00000000-0000-4000-8000-000000000302', true),
  ('00000000-0000-4000-8000-000000000314', '일반 스터디', 'stamp-general', '00000000-0000-4000-8000-000000000302', false);
update public.groups set auto_approve = false where slug = 'stamp-manual';

insert into public.group_members (group_id, user_id, status, joined_at)
select id, '00000000-0000-4000-8000-000000000301',
  case when slug = 'stamp-joining' then 'PENDING' else 'ACTIVE' end,
  case when slug <> 'stamp-joining' then now() end
from public.groups where slug in ('stamp-auto', 'stamp-manual', 'stamp-joining', 'stamp-general');

-- 이전 버전에서 작성한 그룹 기록은 본인의 날짜별 활동에도 한 건으로 표시됩니다.
insert into public.proofs (id, group_id, user_id, problem_key, problem_title, solution_code, accepted_at, created_at)
values ('00000000-0000-4000-8000-000000000321', '00000000-0000-4000-8000-000000000311',
  '00000000-0000-4000-8000-000000000301', 'legacy', '예전 제출', 'print(1)',
  '2025-02-01 02:59:00+09', '2025-02-01 02:59:00+09');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000301', true);
do $$
declare
  record_key uuid := '00000000-0000-4000-8000-000000000331';
  link text := 'https://acmicpc.net/problem/1000';
begin
  assert (select stamp_count = 1 from public.get_profile_stamp_days(2025) where study_day = '2025-01-31'),
    '과거 도장과 새벽 3시 경계';
  assert (select solution_code = 'print(1)' from public.profile_stamps where study_day = '2025-01-31'),
    '과거에 남긴 풀이 코드도 개인 기록에서 조회';
  assert public.create_coding_profile_stamp(record_key, 'A+B', link, 'print(2)') =
    '{"groupCount":2,"pendingCount":1}', '가입 승인 상태인 코딩 그룹만 반영';
  assert public.create_coding_profile_stamp(record_key, 'A+B', link, 'print(2)') =
    '{"groupCount":2,"pendingCount":1}', '재시도 중복 방지';
  assert (select count(*) = 2 from public.profile_stamps), '과거 도장과 새 도장 각 한 건';
  assert (select count(*) = 1 from public.proofs where profile_stamp_id is not null and verification_status = 'AUTO_APPROVED'),
    '새 그룹의 자동 인정 기본값';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000302', true);
do $$ begin
  assert (select count(*) = 0 from public.profile_stamps), '그룹 검수자도 다른 사용자의 개인 기록을 직접 조회할 수 없음';
  insert into public.proof_reviews (proof_id, reviewer_id, decision)
  select id, '00000000-0000-4000-8000-000000000302', 'REJECTED' from public.proofs
  where profile_stamp_id is not null and group_id = '00000000-0000-4000-8000-000000000311';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000301', true);
do $$ begin
  assert (select count(*) = 1 from public.proofs where profile_stamp_id is not null and verification_status = 'REJECTED'),
    '반려한 그룹만 상태 변경';
  assert (select count(*) = 1 from public.proofs where profile_stamp_id is not null and verification_status = 'PENDING'),
    '다른 그룹은 검수 대기 유지';
  assert (select count(*) = 2 from public.profile_stamps), '개인 활동 유지';
  perform public.begin_proof_cancellation('00000000-0000-4000-8000-000000000311',
    '00000000-0000-4000-8000-000000000321');
  assert (select count(*) = 1 from public.profile_stamps), '이전 그룹 기록 취소를 개인 활동에도 반영';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000303', true);
do $$ begin
  assert public.create_coding_profile_stamp('00000000-0000-4000-8000-000000000331',
    'A+B', 'https://acmicpc.net/problem/1000', 'print(3)') =
    '{"groupCount":0,"pendingCount":0}', '그룹 없이도 본인 도장 저장';
  assert (select count(*) = 1 from public.profile_stamps), '사용자마다 기록 키 독립';
  assert (select count(*) = 0 from public.proofs), '가입하지 않은 사용자는 그룹 기록을 조회할 수 없음';
end $$;

rollback;
