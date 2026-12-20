# 도장

스터디 멤버끼리 매일 한 일을 기록하고 서로 확인하는 서비스입니다.
코딩 테스트 풀이, 기상 시각, 착석 시간을 기록하고 주간 도장판에서 누가 얼마나 실천했는지 볼 수 있습니다.

[서비스 열기](https://coding-test-verification.vercel.app/), [사용 안내](docs/USER_FLOW.md), [Chrome 웹스토어에서 설치](https://chromewebstore.google.com/detail/%EB%8F%84%EC%9E%A5/dcgihkihmknleeijlemkkhaofhfkhdhe?hl=ko)

![코딩 테스트 스터디의 주간 도장판과 그룹이 푼 문제 목록](docs/screenshots/readme-group.webp)

## 주요 기능

- 스터디를 만들어 멤버를 초대하거나, 초대 링크로 다른 스터디에 참여할 수 있습니다.
- 풀이 코드나 인증 사진을 첨부해 도장을 찍을 수 있습니다.
- 주간 도장판에서 멤버별로 도장을 찍은 날을 한눈에 볼 수 있습니다.

## 스터디 멤버의 풀이 보기

그룹 화면의 **풀이 기록**에서 다른 멤버가 올린 코드를 열어볼 수 있습니다. 같은 문제를 풀었다면 내 코드와 비교해 다른 접근을 살펴볼 수 있습니다.

![스터디 멤버가 남긴 풀이 코드와 기록 정보](docs/screenshots/readme-solution.webp)

사진 속 코드는 예시 풀이입니다.

## 크롬 확장으로 자동 인증 하기

백준·프로그래머스·LeetCode·NeetCode에서 정답을 맞히면 크롬 확장이 선택한 동작을 자동으로 실행합니다.

1. [Chrome 웹스토어](https://chromewebstore.google.com/detail/%EB%8F%84%EC%9E%A5/dcgihkihmknleeijlemkkhaofhfkhdhe?hl=ko)에서 `Chrome에 추가`를 누릅니다. ZIP으로 설치한 도장이 있다면 [설치 전환 안내](extension/README.md#zip으로-설치한-경우)를 확인합니다.
2. 설치 후 열리는 설정 화면의 `정답 제출 시`에서 `도장만 찍기`, `GitHub 커밋만`, `GitHub 커밋 + 도장 찍기` 중 하나를 고릅니다.
3. GitHub로 로그인합니다. GitHub에 풀이를 올리려면 공개 저장소를 선택합니다.
4. **자동 기록 켜기**를 선택하고 **설정 완료**를 누릅니다. 평소처럼 문제를 제출하면 정답일 때 결과 카드가 뜹니다.

![정답 제출 후 내 활동에 도장이 찍혔음을 보여주는 크롬 확장 결과 카드](docs/screenshots/readme-stamp-result.png)

## 개발 문서

Next.js · TypeScript · Tailwind CSS · Supabase · Vercel

[로컬 실행과 테스트](docs/DEVELOPMENT.md) · [디자인 시스템](docs/DESIGN_SYSTEM.md) · [운영 배포](docs/DEPLOYMENT_HANDOFF.md)
