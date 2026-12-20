# Chrome 웹 스토어 제출 준비

## 개발자 계정과 공개 이메일

- **게시용 Google 계정**은 `for.yso.contact@gmail.com`을 사용합니다. 이 계정에 2단계 인증을 설정하고 개발자 등록비를 결제합니다.
- **게시자 표시 이름**은 `yso`, **확장 프로그램 이름**은 `도장: 코딩 테스트 풀이 자동 기록`입니다. 스토어 연락처에는 게시용 계정과 같은 이메일을 입력하고 인증을 완료합니다.

[개발자 등록](https://developer.chrome.com/docs/webstore/register) · [계정 설정](https://developer.chrome.com/docs/webstore/set-up-account) · [2단계 인증](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification)

## 업로드와 로그인 확인

1. 개발자 등록을 마치면 대시보드에서 **새 항목 추가**를 눌러 `bash extension/release.sh --store`로 만든 ZIP을 올립니다. ZIP을 열면 최상단에 `manifest.json`이 있습니다.
2. 패키지 탭에서 스토어 **항목 ID**를 확인합니다. 현재 ZIP 설치본과 ID가 다르면 Supabase의 **Authentication → URL Configuration → Redirect URLs**에 `https://<스토어-항목-ID>.chromiumapp.org/`를 추가합니다. 기존 ZIP 설치본과 웹의 주소도 허용 목록에 둡니다. GitHub OAuth 앱의 콜백은 Supabase 주소를 그대로 사용합니다.
3. 스토어 ID로 GitHub 로그인을 확인합니다. 테스트할 때는 패키지 탭의 공개 키로 개발용 확장 ID를 맞출 수 있습니다. 일반 ZIP 설치본과 동시에 설치하면 같은 정답을 두 확장이 감지할 수 있으니, 테스트할 확장 하나를 켜고 확인합니다.
4. 실제 스토어 페이지가 열리면 웹과 README의 **확장 다운로드** 링크를 해당 항목으로 연결합니다. Vercel API, Supabase, GitHub 저장소, 내 활동 링크는 현재 서비스 주소를 씁니다.
5. 다음 스토어 업데이트부터는 이미 올린 버전보다 높은 버전으로 ZIP을 만들고 다시 심사를 요청합니다.

[Chrome 업로드 안내](https://developer.chrome.com/docs/webstore/prepare#zip-your-extension-files) · [Chrome 확장 ID 확인](https://developer.chrome.com/docs/extensions/reference/manifest/key) · [로그인 주소](DEPLOYMENT_HANDOFF.md#인증-주소) · [스토어 업데이트](https://developer.chrome.com/docs/webstore/update)

## 스토어 소개 문구 초안

코딩 테스트에서 정답을 맞히면 풀이를 GitHub 공개 저장소에 올리거나 내 활동에 도장을 찍습니다. 두 가지를 함께 쓸 수도 있습니다. 설치 후 열리는 설정 화면에서 기록할 곳을 고르고 **자동 기록 켜기**를 선택해주세요.

도장 웹에서 내 풀이를 다시 볼 수 있습니다. 코딩 스터디에 참여하면 멤버들이 남긴 코드도 확인할 수 있습니다. [도장 웹](https://coding-test-verification.vercel.app/)

백준, 프로그래머스, LeetCode, NeetCode를 지원합니다.

- 대시보드의 홈페이지 URL에도 도장 웹 주소를 입력합니다.
- [128×128 아이콘](../extension/icons/icon128.png)과 [640×400 도장 완료 화면](screenshots/chrome-store-stamp.png)을 올립니다. 화면은 기존 도장 결과 화면에서 바깥 여백을 맞춘 이미지입니다. [스토어 이미지 요건](https://developer.chrome.com/docs/webstore/cws-dashboard-listing#graphic-assets)

## 개인정보 탭에 넣을 내용

**단일 목적** — 지원하는 코딩 테스트 사이트에서 사용자가 맞힌 풀이를 선택한 GitHub 저장소나 도장 활동에 기록합니다.

| 권한 | 설명 |
| --- | --- |
| `identity` | GitHub 로그인 창을 열고 인증 결과를 확장으로 받습니다. |
| `storage` | 확장 세션에 로그인 토큰과 채점 확인을 기다리는 백준 제출을 임시로 보관합니다. 자동 기록 설정과 선택한 저장소는 이 브라우저에 둡니다. |
| `scripting` | 설치·업데이트 때 이미 열려 있는 지원 사이트의 탭에도 제출 감지와 결과 카드에 필요한 파일을 넣습니다. |
| 코딩 테스트 사이트 호스트 | 사용자가 연 지원 사이트에서 본인이 제출한 코드, 채점 결과와 문제 정보를 읽고 결과 카드를 표시합니다. |
| Supabase·Vercel 호스트 | Supabase에서 GitHub 로그인을 처리합니다. 도장 찍기를 선택하면 Vercel의 도장 API로 풀이를 보냅니다. |

개인 식별 정보(GitHub 사용자 이름), 인증 정보(로그인 토큰), 웹사이트 콘텐츠(제출 코드·채점 결과·문제 정보), 지원 사이트에서 처리하는 문제 URL 및 제출 이벤트를 기준으로 데이터 유형을 신고합니다. 화면의 체크박스 명칭과 설명을 확인한 뒤 선택합니다. [Chrome 개인정보 탭 안내](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [사용자 데이터 유형](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)

## 개인정보처리방침 초안에 반영할 동작

[개인정보처리방침 초안](PRIVACY_POLICY_DRAFT.md)에 공개 문구를 작성했습니다.

- **로그인** — GitHub와 Supabase를 통해 사용자 계정을 확인합니다. 토큰은 확장 세션에 보관하고 GitHub 사용자 이름, 선택한 저장소와 동작은 로컬에 저장합니다. 브라우저를 재시작하거나 확장을 업데이트하면 다시 로그인해야 합니다.
- **GitHub 커밋** — 선택한 공개 저장소에 풀이 코드와 README를 올립니다. README에는 문제 정보와 원문 링크가 들어가며, 일부 플랫폼에서는 문제 설명도 들어갑니다. 공개 저장소에 올린 파일은 다른 사람이 열어볼 수 있습니다.
- **도장 찍기** — Vercel의 도장 API에 인증 토큰, 문제 제목·URL, 풀이 코드와 기록 키를 보냅니다. Supabase에 프로필 도장과 해당하는 참여 스터디의 풀이 기록을 저장합니다. 스터디 기록은 권한이 있는 멤버가 확인할 수 있습니다. 그룹에서 Discord 알림을 사용하면 표시 이름과 도장 활동이 해당 Discord 채널에 전달될 수 있습니다.
- **웹 성능 측정** — 도장 웹에는 Vercel Speed Insights가 연결돼 있습니다. 웹 성능 측정값에는 방문 경로, 브라우저·기기 유형, 로딩 속도 등이 포함될 수 있습니다. [Speed Insights가 수집하는 항목](https://vercel.com/docs/speed-insights/privacy-policy)

공개 전에 보관 기간과 열람·삭제 요청 처리 방법을 확정합니다. 프로필에서 계정을 탈퇴하는 기능이 생기기 전에는 문의 이메일로 삭제 요청을 받습니다. 웹에서 로그인 없이 방침을 열 수 있도록 배포하고, 홈페이지와 대시보드 개인정보 탭에 링크합니다. Chrome 웹 스토어의 사용자 데이터 정책과 제한된 사용 요건을 준수하는지 확인하고 방침에 명시합니다. [Chrome 사용자 데이터 정책](https://developer.chrome.com/docs/webstore/program-policies/policies#protecting-user-privacy)

## 심사 요청 전 확인

- 스토어 검색에 노출하려면 **공개**, 링크 받은 사람에게 먼저 공유하려면 **미등록**을 선택합니다. 두 방식 모두 심사를 받습니다. [배포 범위 설정](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution#set-the-visibility)
- 스토어 ID로 GitHub 로그인과 로그아웃을 확인합니다. 자동 기록을 끄면 기록이 생기지 않는지 확인합니다. 모드를 바꿀 때마다 다시 켜고 선택한 곳에 기록이 남는지 확인합니다. 결과 카드의 저장소와 내 활동 링크도 열어 봅니다.
- 심사 담당자가 같은 흐름을 따라갈 수 있도록 **Test instructions**에 테스트 경로와 필요한 계정 조건을 적습니다. 별도 테스트 계정이 필요하면 테스트 전용으로 준비합니다. [Chrome 심사 안내](https://developer.chrome.com/docs/webstore/cws-dashboard-test-instructions)
- 백준허브 1.9.3은 2026년 12월 2일에 Chrome 웹 스토어에서 업데이트됐고, 공개 코드에는 백준의 문제 설명·입력·출력을 README에 넣는 동작이 있습니다. 도장도 스토어에 제출할 때 비슷한 기능을 설명하는 사례로 참고할 수 있습니다. [백준허브 스토어 페이지](https://chromewebstore.google.com/detail/ccammcjdkpgjmcpijpahlehmapgmphmk?hl=ko) · [백준허브 README 생성 코드](https://github.com/BaekjoonHub/BaekjoonHub/blob/master/scripts/baekjoon/parsing.js#L114-L135)
- 본문 재게시 범위는 플랫폼별로 확인합니다. 백준의 개정 약관 제11조는 문제의 외부 복제·재배포에 권리자 허락이나 법령상 근거를 요구합니다. 허용 범위가 확인되기 전에는 문제 제목·원문 링크·사용자 풀이만 올리는 방안을 검토합니다. [백준 이용약관](https://acmicpc.net/terms) · [현재 본문 게시 조건](../extension/README.md#본문-게시-조건) · [Chrome 지식재산권 정책](https://developer.chrome.com/docs/webstore/program-policies/policies#impersonation-intellectual-property)

### Test instructions 입력 초안

1. Open the setup tab that appears after installation or the Dojang extension popup. Under **정답 제출 시**, select **도장만 찍기** (record a stamp) and sign in with GitHub. Read the data disclosure and check **자동 기록 켜기** (enable automatic recording). No repository is needed in this mode.
2. On a supported coding platform, open a practice problem and submit your own solution using the site's usual submission button. When the site accepts the solution, Dojang shows a result card. Open the link on that card to see the record under **내 활동** (My activity).
3. To test GitHub upload, select **GitHub 커밋만**, connect GitHub, and select a public repository you own. Enable automatic recording again, submit an accepted solution, and open the committed files from the result card.
4. To test both actions together, select **GitHub 커밋 + 도장 찍기**, enable automatic recording again, and submit a new accepted solution. The card shows both results.
