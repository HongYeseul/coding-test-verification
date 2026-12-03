const STUDY_DAY_OFFSET_MS = 3 * 60 * 60 * 1000;

/** 한국시간 새벽 3시를 기준으로 도장판의 날짜를 구합니다. */
export function studyToday(at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(at.getTime() - STUDY_DAY_OFFSET_MS));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
