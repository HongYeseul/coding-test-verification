-- 로그인하지 않은 방문자에게 무엇이 보이고 무엇이 막히는지 확인하고 모두 롤백합니다.
begin;
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-0000000000c9','public-owner@example.invalid'),
 ('00000000-0000-4000-8000-0000000000ca','public-member@example.invalid');
update public.profiles set display_name='공개멤버', github_login='public-member'
 where id='00000000-0000-4000-8000-0000000000ca';
insert into public.groups(id,name,slug,owner_id,is_public,requires_photo) values
 ('00000000-0000-4000-8000-0000000000d9','공개 스터디','public-board-test','00000000-0000-4000-8000-0000000000c9',true,false),
 ('00000000-0000-4000-8000-0000000000da','비공개 스터디','private-board-test','00000000-0000-4000-8000-0000000000c9',false,false);
insert into public.group_members(group_id,user_id,role,status,joined_at) values
 ('00000000-0000-4000-8000-0000000000d9','00000000-0000-4000-8000-0000000000ca','MEMBER','ACTIVE',now()),
 ('00000000-0000-4000-8000-0000000000da','00000000-0000-4000-8000-0000000000ca','MEMBER','ACTIVE',now());
insert into storage.objects(bucket_id,name,metadata) values
 ('proof-evidence','00000000-0000-4000-8000-0000000000d9/00000000-0000-4000-8000-0000000000ca/00000000-0000-4000-8000-0000000000c1.png','{"mimetype":"image/png","size":1000}'),
 ('proof-evidence','00000000-0000-4000-8000-0000000000d9/00000000-0000-4000-8000-0000000000ca/00000000-0000-4000-8000-0000000000c2.png','{"mimetype":"image/png","size":1000}'),
 ('proof-evidence','00000000-0000-4000-8000-0000000000d9/00000000-0000-4000-8000-0000000000ca/00000000-0000-4000-8000-0000000000c3.png','{"mimetype":"image/png","size":1000}');
insert into public.proofs(group_id,user_id,problem_key,accepted_at,evidence_path,verification_status,problem_url) values
 ('00000000-0000-4000-8000-0000000000d9','00000000-0000-4000-8000-0000000000ca','승인',now(),
  '00000000-0000-4000-8000-0000000000d9/00000000-0000-4000-8000-0000000000ca/00000000-0000-4000-8000-0000000000c1.png',
  'MANUAL_REVIEWED','https://acmicpc.net/problem/1000'),
 ('00000000-0000-4000-8000-0000000000d9','00000000-0000-4000-8000-0000000000ca','자동 인정',now(),
  '00000000-0000-4000-8000-0000000000d9/00000000-0000-4000-8000-0000000000ca/00000000-0000-4000-8000-0000000000c2.png',
  'AUTO_APPROVED',null),
 ('00000000-0000-4000-8000-0000000000d9','00000000-0000-4000-8000-0000000000ca','반려',now(),
  '00000000-0000-4000-8000-0000000000d9/00000000-0000-4000-8000-0000000000ca/00000000-0000-4000-8000-0000000000c3.png',
  'REJECTED',null);

insert into public.proofs(group_id,user_id,problem_key,accepted_at,created_at,verification_status)
select '00000000-0000-4000-8000-0000000000d9','00000000-0000-4000-8000-0000000000c9',
  proof.key, now(), timezone('Asia/Seoul', date_trunc('week', private.study_date(now()))::date + time '03:00')
    + proof.offset_from_week_start, 'API_VERIFIED'
from (values ('이번 주 시작', interval '0'), ('지난 주 마지막', interval '-1 second'))
  proof(key, offset_from_week_start);
insert into public.proofs(group_id,user_id,problem_key,accepted_at,verification_status)
values ('00000000-0000-4000-8000-0000000000da','00000000-0000-4000-8000-0000000000c9',
  '비공개 인정',now(),'AUTO_APPROVED');

set local role anon;
do $$
declare
 board jsonb;
 leader jsonb;
 directory jsonb;
 entry jsonb;
begin
 -- 비공개 그룹은 리더보드를 열어주지 않습니다.
 assert public.get_public_group_board('private-board-test') is null, '비공개 그룹 리더보드 차단';
 assert public.get_public_group_board('없는-그룹') is null, '없는 그룹 처리';

 board := public.get_public_group_board('public-board-test');
 assert board->>'name' = '공개 스터디', '공개 그룹 이름';
 -- 소유자와 멤버 두 명입니다.
 assert (board->>'memberCount')::int = 2, '공개 그룹 인원수';

 select element into leader
 from jsonb_array_elements(board->'members') element
 where element->>'displayName' = '공개멤버';
 -- 승인과 자동 인정만 세고 반려는 빼야 합니다.
 assert (leader->>'totalApproved')::int = 2, '누적 인정 집계';
 assert (leader->>'weekApproved')::int = 2, '주간 인정 집계';
 -- 닉네임과 집계 외에는 내보내지 않습니다.
 assert not (leader ? 'githubLogin'), 'GitHub 아이디 비공개';
 assert not (leader ? 'bio'), '한 줄 소개 비공개';
 assert not (leader ? 'userId'), '사용자 식별자 비공개';
 assert not (board ? 'problems'), '문제 링크 비공개';

 -- 목록에는 비공개 그룹도 이름과 인원수까지 나옵니다.
 directory := public.get_group_directory();
 select value into entry from jsonb_array_elements(directory->'groups')
 where value->>'slug' = 'private-board-test';
 assert (entry->>'isPublic')::boolean = false and (entry->>'memberCount')::int = 2,
   '비공개 그룹 이름과 인원수 표시';
 assert entry->'weekApproved' = 'null'::jsonb and entry->'days' = 'null'::jsonb,
   '비공개 그룹 주간 집계 숨김';
 select value into entry from jsonb_array_elements(directory->'groups')
 where value->>'slug' = 'public-board-test';
 assert (entry->>'weekApproved')::int = 3, '공개 그룹 주간 집계는 월요일 새벽 3시부터 인정만 포함';
 assert jsonb_array_length(entry->'days') = 7, '기록이 없는 요일도 표시';
 assert (select sum((value->>'approved')::int) from jsonb_array_elements(entry->'days')) = 3,
   '일별 인정 합계가 주간 합계와 일치';

 -- 표는 계속 잠겨 있어야 합니다. 함수가 유일한 공개 통로입니다.
 begin
  perform 1 from public.groups;
  raise exception 'anon 그룹 표 조회 허용';
 exception when insufficient_privilege then null; end;
 begin
  perform 1 from public.profiles;
  raise exception 'anon 프로필 표 조회 허용';
 exception when insufficient_privilege then null; end;
 begin
  perform 1 from public.proofs;
  raise exception 'anon 기록 표 조회 허용';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select '비공개 차단·공개 범위·표 접근 차단 검증 통과, 테스트 데이터 롤백 완료' as result;
