export const REVIEW_INTRO_CHANGE_EVENT = "dojang-review-intro-change";
export const REVIEW_INTRO_DISMISSED = "dismissed";

/** 안내 확인 여부는 사용자와 기능 버전별로 보관합니다. */
export function reviewIntroKey(userId: string) {
  return `dojang:review-intro:v1:${userId}`;
}

export function reviewIntroCheckedDay(day: string) {
  return `checked:${day}`;
}

/** 오늘 추천할 문제가 없었다면 다음날 다시 확인합니다. 닫은 안내에는 만료일이 없습니다. */
export function shouldCheckReviewIntro(saved: string | null, today: string) {
  return saved !== REVIEW_INTRO_DISMISSED && saved !== reviewIntroCheckedDay(today);
}

/** 같은 탭에서 확인한 추천 여부는 학습일이 바뀔 때까지만 사용합니다. */
export function reviewIntroStatus(saved: string | null, availableDay: string | null, today: string) {
  if (!shouldCheckReviewIntro(saved, today)) return "hidden";
  return availableDay === today ? "available" : "check";
}
