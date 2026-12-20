# 도장 크롬 확장 프로그램

백준·프로그래머스·LeetCode·NeetCode에서 정답을 맞히면 GitHub에 풀이를 올리거나 내 프로필에 도장을 찍습니다.

## 설치와 사용

1. [Chrome 웹스토어](https://chromewebstore.google.com/detail/%EB%8F%84%EC%9E%A5/dcgihkihmknleeijlemkkhaofhfkhdhe?hl=ko)에서 `Chrome에 추가`를 누릅니다.
2. 설치 후 자동으로 열리는 설정 화면의 `정답 제출 시`에서 `GitHub 커밋만`, `도장만 찍기`, `GitHub 커밋 + 도장 찍기` 중 하나를 고릅니다.
3. `GitHub로 로그인`합니다. GitHub에 풀이를 올리려면 공개 저장소를 선택합니다. `도장 계정으로 로그인`이 보이면 해당 버튼으로 로그인도 마칩니다. 로그인 창이 닫히면 설정 화면에서 이어서 진행합니다.
4. `자동 기록 켜기`를 선택한 뒤 `설정 완료`를 누릅니다. 평소처럼 문제를 제출하면 정답일 때 선택한 곳에 기록합니다. 결과 카드에서 저장소나 내 활동을 열 수 있습니다.

설정 화면을 닫았거나 설정을 바꾸려면 브라우저 도구 모음의 도장 아이콘을 누릅니다. **정답 제출 시**에서 다른 동작을 선택하면 기록 위치를 확인하고 자동 기록을 다시 켭니다. 제출 뒤 계정이나 저장소를 바꿨다면 풀이를 다시 제출합니다.

GitHub에 올리지 못하면 카드에서 **다시 올리기** 또는 **GitHub 다시 연결**을 누릅니다. 도장만 실패했다면 **도장 다시 찍기**를 누릅니다.
대회 제출이나 실행(Run) 결과는 감지하지 않습니다.

### 업데이트

Chrome 웹스토어에서 설치한 도장은 Chrome이 자동으로 업데이트합니다. 팝업에서 설치된 버전을 확인할 수 있습니다.

### ZIP으로 설치한 경우

스토어 버전으로 옮기려면 `chrome://extensions`에서 기존 도장을 끈 뒤 [Chrome 웹스토어](https://chromewebstore.google.com/detail/%EB%8F%84%EC%9E%A5/dcgihkihmknleeijlemkkhaofhfkhdhe?hl=ko)에서 도장을 설치합니다. 새로 설치한 도장에서 다시 로그인하고, 기록 위치를 설정한 뒤 `자동 기록 켜기`를 선택합니다. 열어 둔 문제 탭도 새로고침합니다.

ZIP으로 직접 설치하거나 업데이트하는 방법은 [GitHub 릴리스의 ZIP 설치 안내](https://github.com/HongYeseul/coding-test-verification/releases/tag/extension-v1.0.0#zip으로-설치)에서 확인할 수 있습니다.

## 저장되는 파일

한 문제의 풀이 코드와 README를 한 번에 커밋합니다. 같은 문제를 다시 풀면 같은 파일의 변경 이력으로 남습니다.
파일 내용이 같으면 새 커밋을 만들지 않습니다. 빈 저장소에는 처음에 초기화 커밋이 생길 수 있습니다.

```text
백준/1000/solution.py
백준/1000/README.md
프로그래머스/42746. 가장 큰 수/solution.py
프로그래머스/42746. 가장 큰 수/README.md
LeetCode/two-sum/solution.cpp
LeetCode/two-sum/README.md
NeetCode/duplicate-integer/solution.py
NeetCode/duplicate-integer/README.md
```

README에는 문제 제목, 플랫폼, 난이도, 원문 링크를 적습니다.
백준·프로그래머스 연습 문제·LeetCode는 열린 페이지에서 읽은 문제 본문도 마크다운으로 바꿔 출처와 함께 올립니다.
백준은 같은 탭에서 문제를 열고 제출해야 본문이 포함됩니다. NeetCode 문제 본문은 수집하지 않습니다.
본문을 읽을 수 없거나 변환한 본문이 30,000자를 넘으면 풀이 코드와 문제 정보만 올립니다.

확장은 열린 페이지에서 사용자가 제출한 코드와 채점 결과를 읽습니다. 플랫폼에 제출 기록이나 문제를 다시 요청하지 않습니다.
힌트, 공식 풀이, 다른 사람의 풀이, 비공개 채점용 테스트케이스는 수집하지 않습니다.

## 본문 게시 조건

백준 문제를 외부에 복제하거나 다시 게시하려면 권리자 허락이나 법령상 근거가 필요합니다. [백준 이용약관 제11조](https://acmicpc.net/terms)

프로그래머스는 공식 안내에 따라 **코딩테스트 연습** 분류에서 별도 저작권 표시가 없는 문제만 출처와 함께 올립니다.
기업 과제관과 선발관 문제의 본문은 올리지 않습니다.

LeetCode는 문제 본문의 재게시를 허용하는 공식 안내를 확인하지 못했습니다. 출처 표기가 게시 허락을 대신하지는 않습니다.
공개 저장소에 올리기 전에 이용 조건을 확인해주세요. 별도 저작권 표시가 있는 본문은 생략합니다. [LeetCode 이용약관](https://leetcode.com/terms/)

## 로그인과 권한

GitHub 로그인은 Supabase를 통해 이뤄집니다. 풀이를 올릴 때는 GitHub에 공개 저장소 쓰기 권한(`public_repo`)을 요청합니다.
이 권한은 계정에서 쓰기 권한이 있는 공개 저장소 전체에 적용됩니다. 확장에서 풀이를 올릴 곳은 사용자가 선택합니다.

도장을 찍으면 문제 제목·링크·풀이 코드가 내 프로필에 저장됩니다. 참여 중인 코딩 테스트 스터디 중 기록 종류가 **도장만 찍기** 또는 **몇 시에 했는지**인 곳에도 자동으로 반영됩니다.
문제 본문은 GitHub README에만 씁니다.

로그인 토큰은 확장의 브라우저 세션에 보관합니다. 브라우저를 다시 시작하거나 확장을 업데이트한 뒤에도, GitHub 커밋을 사용하고 같은 GitHub 계정에 로그인되어 있으면 첫 제출 때 연결을 복구합니다. 자동으로 연결되지 않거나 도장만 찍는 모드라면 팝업에서 다시 로그인합니다.
팝업에서 로그아웃하면 로그인 정보와 저장소 선택이 지워집니다.
GitHub에 허용한 권한도 없애려면 [Authorized OAuth Apps](https://github.com/settings/applications)에서 도장의 권한을 철회합니다.

## 개발과 릴리스

로컬에서는 `extension/` 폴더를 그대로 불러옵니다. 설치용 사본이 필요하면 저장소 루트에서 `bash extension/install.sh`를 실행합니다.
확장에는 Supabase 프로젝트 주소와 Publishable Key만 넣습니다. 관리자 키는 넣지 않습니다.

확장 ID는 manifest의 `key`로 고정합니다. 키를 바꾸면 로그인 복귀 주소도 달라집니다. 현재 확장에 필요한 주소는 [배포 인수인계](../docs/DEPLOYMENT_HANDOFF.md#인증-주소)에서 확인할 수 있습니다.

릴리스할 때는 [개발 안내](../docs/DEVELOPMENT.md#테스트)의 검사를 실행하고, manifest 버전, [확장 릴리스 노트](RELEASE_NOTES.md), [웹 릴리스 노트](../src/lib/release-notes.ts)를 함께 갱신합니다.

```bash
bash extension/release.sh            # 배포용 ZIP 생성
bash extension/release.sh --publish  # 현재 커밋에 태그를 달고 GitHub 릴리스 생성
bash extension/release.sh --store    # Chrome 웹 스토어 업로드용 ZIP 생성
```

스토어에 처음 올릴 때는 [Chrome 웹 스토어 제출 안내](../docs/CHROME_WEB_STORE.md)를 참고합니다.
