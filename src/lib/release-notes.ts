import manifest from "../../extension/manifest.json";

/**
 * 웹과 크롬 확장의 릴리스 기록입니다.
 *
 * 카드는 면마다 최신 하나씩만 보여주고, 전부는 `/releases`가 집니다. 지난 기록을
 * GitHub 릴리스로 보내면 거기엔 확장 이야기밖에 없어 웹이 소식 없는 제품처럼 보입니다.
 *
 * 확장 버전은 `extension/manifest.json`에서 직접 읽습니다. 손으로 옮겨 적으면
 * 릴리스를 낸 뒤 웹만 옛 번호를 가리키는 일이 생깁니다. 웹은 번호가 없어 배포한
 * 날짜로 가릅니다 — 계속 배포하는 쪽이라 번호를 붙여도 아무도 외우지 않습니다.
 */
export const EXTENSION_VERSION = manifest.version;

export const EXTENSION_DOWNLOAD_URL =
  "https://chromewebstore.google.com/detail/%EB%8F%84%EC%9E%A5/dcgihkihmknleeijlemkkhaofhfkhdhe?hl=ko";

export const GITHUB_RELEASE_URL =
  "https://github.com/HongYeseul/coding-test-verification/releases";

export type ReleaseSurface = "WEB" | "EXTENSION";

export type Release = {
  surface: ReleaseSurface;
  /**
   * 확장의 지난 버전에만 적습니다. 가장 최근 것은 비워 두어야 manifest를 따라갑니다 —
   * 적어 두면 릴리스를 낸 뒤 여기만 옛 번호로 남습니다.
   */
  version?: string;
  /** 배포한 날. `YYYY-MM-DD` */
  date: string;
  /** 이번에 무엇이 좋아졌는지 한 줄로. */
  summary: string;
  /** 바뀐 것. 한 줄에 하나씩. */
  highlights: string[];
};

/** 최신이 위로 옵니다. 새 배포를 낼 때 맨 앞에 더합니다. */
export const RELEASES: Release[] = [
  {
    surface: "WEB",
    date: "2026-12-24",
    summary: "내 프로필에서 다시 풀어 볼 문제를 추천합니다.",
    highlights: [
      "마지막 도장 날짜를 기준으로 하루 최대 두 문제 추천",
      "추천 문제가 생겼을 때 프로필 메뉴에서 안내",
      "그룹 현황판 조회 최적화",
    ],
  },
  {
    surface: "EXTENSION",
    date: "2026-12-21",
    summary: "자동 커밋 메시지에서 도장 저장소 주소를 제거했습니다.",
    highlights: [],
  },
  {
    surface: "EXTENSION",
    version: "1.0.3",
    date: "2026-12-21",
    summary: "설치 후 초기 설정 화면에서 GitHub 로그인과 자동 기록 설정을 진행할 수 있습니다.",
    highlights: [],
  },
  {
    surface: "EXTENSION",
    version: "1.0.2",
    date: "2026-12-09",
    summary: "Mac에서 LeetCode 풀이를 ⌘ Enter로 제출했을 때 자동 기록이 누락되던 오류를 수정했습니다.",
    highlights: [],
  },
  {
    surface: "WEB",
    date: "2026-12-07",
    summary: "도장 웹 제목과 확장 설치 안내를 정리했습니다.",
    highlights: [
      "웹 제목을 도장 | 스터디 활동 기록으로 변경",
      "받으러 가기 버튼에서 Chrome 웹 스토어로 이동",
    ],
  },
  {
    surface: "EXTENSION",
    version: "1.0.1",
    date: "2026-12-07",
    summary: "브라우저를 다시 시작한 뒤에도 GitHub 연결을 자동으로 복구합니다.",
    highlights: [
      "같은 GitHub 계정으로 로그인되어 있으면 첫 제출 때 연결 복구",
      "문제를 열 때 자동 기록 설정을 읽지 못하면 다시 확인",
    ],
  },
  {
    surface: "EXTENSION",
    version: "1.0.0",
    date: "2026-12-04",
    summary: "풀이가 어디에 남는지 확인하고 자동 기록을 켤 수 있습니다.",
    highlights: ["백준 서브태스크 100점 결과도 정답으로 기록"],
  },
  {
    surface: "EXTENSION",
    version: "0.4.1",
    date: "2026-12-04",
    summary: "GitHub 커밋과 도장 찍기를 동시에 시작해, 둘 다 끝날 때까지 기다리는 시간을 줄였습니다.",
    highlights: ["둘 중 하나가 실패하면 그 작업만 다시 할 수 있습니다."],
  },
  {
    surface: "WEB",
    date: "2026-12-03",
    summary: "그룹 기록을 최신순으로 10개씩 볼 수 있습니다.",
    highlights: [
      "페이지를 넘길 때 검색과 필터 유지",
      "오늘 인증 인원과 멤버별 기록을 주간 도장판에 표시",
    ],
  },
  {
    surface: "WEB",
    date: "2026-12-03",
    summary: "웹 버튼과 입력창을 보기 편하게 맞췄습니다.",
    highlights: [
      "버튼과 기록 필터의 높이와 모서리 통일",
      "도장판과 기록에 GitHub 프로필 사진 표시",
      "도장판 새로고침을 아이콘 버튼으로 변경",
    ],
  },
  {
    surface: "WEB",
    date: "2026-12-03",
    summary: "웹 화면을 정리하고 오른쪽 프로필 메뉴를 추가했습니다.",
    highlights: [
      "프로필 메뉴에서 내 프로필, 내 그룹, 로그아웃 이용",
      "그룹 가입·생성 및 프로필 편집을 대화상자에서 진행",
      "도장판 집계 문구를 인증으로 통일",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.4.0",
    date: "2026-12-03",
    summary: "정답 도장을 내 프로필과 코딩 스터디에 자동으로 남깁니다.",
    highlights: [
      "스터디 선택 없이 코딩 도장 자동 반영",
      "GitHub 저장소 없이 도장만 찍기 지원",
    ],
  },
  {
    surface: "WEB",
    date: "2026-12-03",
    summary: "프로필에서 지금까지 찍은 도장을 확인할 수 있습니다.",
    highlights: [
      "과거 인증을 포함한 프로필 활동 잔디",
      "날짜별 활동 기록과 풀이 코드 보기",
      "새 스터디에 자동 인정 기본 적용",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.3.2",
    date: "2026-12-03",
    summary: "백준 제출 감지를 고치고 팝업에 버전 정보를 추가했습니다.",
    highlights: [
      "백준 정답 제출 누락 수정",
      "설치 버전과 새 버전 안내 추가",
      "팝업의 중복 안내와 저장소 이름 표시 정리",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.3.1",
    date: "2026-12-03",
    summary: "백준에서도 정답 풀이를 자동으로 올립니다.",
    highlights: [
      "풀이 코드와 문제 설명을 GitHub에 자동 커밋",
      "GitHub 커밋만 또는 스터디 도장 찍기까지 선택",
      "도장 찍기 실패 시 재시도 지원",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.3.0",
    date: "2026-11-02",
    summary: "정답 풀이를 스터디 기록 없이 GitHub 저장소에 자동으로 올립니다.",
    highlights: [
      "팝업에서 GitHub로 로그인하고 공개 저장소를 선택합니다",
      "정답 제출 시 풀이 코드와 README가 자동으로 올라갑니다",
      "LeetCode 본문도 원문 링크와 함께 README에 남깁니다",
      "Supabase는 로그인에만 쓰고 풀이를 서비스 서버에 저장하지 않습니다",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.2.14",
    date: "2026-10-01",
    summary: "프로그래머스 풀이를 저장소에 올릴 때 문제 설명도 함께 올라갑니다.",
    highlights: [
      "코딩테스트 연습 문제만 올리고, 프로그래머스가 요구하는 출처 문구를 맨 끝에 붙입니다",
      "문제 설명은 도장 서버로 보내지 않고 내 저장소에만 올라갑니다",
      "기업 과제관 문제나 별도 저작권 표시가 붙은 문제는 설명을 올리지 않습니다",
      "NeetCode와 LeetCode는 지금처럼 문제 설명을 읽지도 올리지도 않습니다",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.2.13",
    date: "2026-09-30",
    summary: "GitHub 저장소 연결이 풀려도 대부분 저절로 다시 이어집니다.",
    highlights: [
      "GitHub가 토큰을 거절하면 창 없이 새 권한을 받아 한 번 더 올립니다",
      "그래도 안 되면 결과 카드에서 바로 ‘GitHub 다시 연결’을 누를 수 있습니다",
      "긴 문제 제목이 카드 밖으로 밀려 잘리던 것을 고쳤습니다",
      "1분 안에 두 문제를 올리면 두 번째가 실패하던 것을 고쳤습니다",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.2.12",
    date: "2026-09-29",
    summary: "LeetCode에서도 도장 찍기 단추가 제대로 보입니다.",
    highlights: [
      "LeetCode 화면에서 카드의 도장 찍기 단추가 보이지 않던 것을 고쳤습니다",
      "저장소 커밋 끝에 어느 서비스가 올렸는지 한 줄 남깁니다",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.2.11",
    date: "2026-09-29",
    summary: "LeetCode에서도 정답을 맞히면 그 자리에서 도장을 찍습니다.",
    highlights: [
      "제출(Submit)이 정답이면 프로그래머스·NeetCode와 같은 카드가 뜹니다",
      "실행(Run)은 결과가 Accepted여도 카드를 띄우지 않습니다",
      "저장소에 올리면 커밋 메시지에 난이도와 시간·메모리가 들어갑니다",
      "대회 문제에서는 카드가 뜨지 않습니다",
    ],
  },
  {
    surface: "WEB",
    date: "2026-09-27",
    summary: "초대코드로 신청하면 바로 멤버가 되게 할 수 있습니다.",
    highlights: [
      "소유자가 그룹 설정에서 ‘가입 자동 승인’을 켜면 신청마다 승인하지 않아도 됩니다",
      "켜기 전에 들어온 신청은 그대로 멤버 관리에서 승인합니다",
      "초대 창과 가입 화면의 안내가 설정에 맞게 바뀝니다",
      "착석 스터디 도장판에서 이웃한 날의 시간이 겹치지 않게 4h50m처럼 붙여 적습니다",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.2.10",
    date: "2026-09-27",
    summary: "처음 쓰는 사람도 팝업에서 GitHub로 바로 로그인됩니다.",
    highlights: [
      "팝업의 ‘GitHub로 로그인’을 마치고 다시 열면 바로 도장 찍기 화면이 나옵니다",
      "GitHub 로그인 창을 거쳐야 할 때 로그인이 남지 않던 것을 고쳤습니다",
    ],
  },
  {
    surface: "WEB",
    date: "2026-09-27",
    summary: "화면 곳곳의 말과 동작을 한결같이 맞췄습니다.",
    highlights: [
      "자동 인정된 기록도 소유자와 검수자가 반려할 수 있습니다",
      "기록을 취소하기 전에 한 번 묻습니다",
      "현황표는 어디서나 ‘도장판’, 기록을 남기는 일은 어디서나 ‘도장 찍기’로 부릅니다",
      "지난 주를 볼 때 오늘 띠와 차트가 이번 주처럼 말하던 것을 고쳤습니다",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.2.9",
    date: "2026-09-27",
    summary: "정답 카드에서 바로 GitHub 저장소를 연결하고 고릅니다.",
    highlights: [
      "카드의 저장소 줄에서 연결하고, 올릴 저장소를 고르거나 새로 만듭니다",
      "연결하면 저장소 이름이 보이고, 누르면 그 저장소가 열립니다",
      "커밋 메시지에 난이도와 시간·메모리가 들어갑니다",
      "도장 찍기 전과 후 카드의 줄 순서를 같게 맞췄습니다",
      "코딩 테스트 스터디에만 찍고, 오류는 한국어로 알려 줍니다",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.2.8",
    date: "2026-09-24",
    summary: "도장을 찍으면 풀이를 내 GitHub 저장소에도 올릴 수 있습니다.",
    highlights: [
      "팝업에서 GitHub 저장소를 연결하고 올릴 저장소를 고르거나 새로 만듭니다",
      "카드로 도장을 찍으면 코드와 문제 정보가 그 저장소에 한 번에 올라갑니다",
      "문제 설명은 올리지 않고 제목·링크·태그만 적습니다",
      "공개 저장소만 고를 수 있고, 연결하지 않으면 지금과 같습니다",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.2.7",
    date: "2026-09-23",
    summary: "문제를 열어 둔 채 확장을 설치하거나 바꿔도 바로 도장을 찍을 수 있습니다.",
    highlights: [
      "설치하거나 새 버전으로 바꿀 때 열려 있던 문제 탭에서도 정답 카드가 뜹니다",
      "확장을 바꾸기 전에 뜬 카드에서 도장 찍기가 멈추던 문제를 고쳤습니다",
    ],
  },
  {
    surface: "WEB",
    date: "2026-09-15",
    summary: "스터디에서 일어난 일을 디스코드로 받을 수 있습니다.",
    highlights: [
      "착석·퇴근·응원·검수가 있을 때마다 디스코드 채널로 알림을 받을 수 있습니다",
      "알림을 누르면 그 스터디 화면이 바로 열립니다",
      "소유자가 디스코드 초대 링크를 넣어 두면 멤버 화면에 ‘디스코드에서 알림 받기’ 버튼이 생깁니다",
      "오늘 도장 현황과 문제 목록을 보기 편하게 정리했습니다",
    ],
  },
  {
    surface: "WEB",
    date: "2026-09-14",
    summary: "코딩 테스트가 아닌 스터디도 쓸 수 있게 됐습니다.",
    highlights: [
      "기상 스터디는 몇 시에 찍었는지, 착석 스터디는 얼마나 앉아 있었는지 함께 남습니다",
      "착석 스터디는 앉을 때와 일어날 때 도장을 한 번씩 찍습니다",
      "목표는 멤버마다 따로 정하고, 한 주 기록을 차트로 봅니다",
      "남의 기록에 응원을 남길 수 있습니다",
      "오늘 누가 찍었는지 스터디 화면 맨 위에서 바로 봅니다",
      "화면 전체를 종이 장부처럼 다시 그렸습니다",
    ],
  },
  {
    surface: "EXTENSION",
    version: "0.2.6",
    date: "2026-09-14",
    summary:
      "프로그래머스와 NeetCode에서 정답을 맞히면 방금 제출한 코드까지 남길 수 있습니다.",
    highlights: [
      "프로그래머스에 이어 NeetCode가 추가됐습니다",
      "NeetCode 문제 링크도 인식합니다",
      "카드와 팝업 색을 웹 화면과 맞췄습니다",
    ],
  },
  {
    surface: "WEB",
    date: "2026-09-13",
    summary: "화면 곳곳의 말을 하나로 맞췄습니다.",
    highlights: [
      "기록을 남기는 행동은 어디서나 ‘도장 찍기’로 부릅니다",
      "이름이 바뀐 뒤에도 옛 이름이 남아 있던 아홉 곳을 고쳤습니다",
    ],
  },
];

export const surfaceLabels: Record<ReleaseSurface, string> = {
  WEB: "웹",
  EXTENSION: "크롬 확장",
};

/** 목록에 붙일 이름입니다. 확장은 번호가 있어야 어느 것을 받았는지 압니다. */
export function releaseName(release: Release) {
  if (release.surface === "EXTENSION") {
    return `${surfaceLabels.EXTENSION} ${release.version ?? EXTENSION_VERSION}`;
  }
  return surfaceLabels.WEB;
}

/** 면마다 가장 최근 것 하나씩. 카드가 쓰는 값입니다. */
export function latestReleases() {
  return (["WEB", "EXTENSION"] as const)
    .map((surface) => RELEASES.find((release) => release.surface === surface))
    .filter((release): release is Release => release !== undefined);
}

/** 받을 것이 있는 확장 릴리스인지. 지난 버전에는 받기 단추를 달지 않습니다. */
export function isLatestExtension(release: Release) {
  return release.surface === "EXTENSION" && !release.version;
}

/** 2026-09-15 → 2026.09.15 */
export function releaseDate(release: Release) {
  return release.date.replaceAll("-", ".");
}
