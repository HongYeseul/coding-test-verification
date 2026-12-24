import type { SupabaseClient } from "@supabase/supabase-js";

import { problemLink } from "./proof-input.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const REVIEW_INTERVALS = [1, 3, 7, 14, 30];
const MAX_RECOMMENDATIONS = 2;
const PAGE_SIZE = 500;

type ReviewStamp = {
  id: string;
  title: string | null;
  problem_url: string | null;
  study_day: string;
  created_at: string;
};

export type ReviewRecommendation = {
  url: string;
  platform: string;
  title: string;
  daysAgo: number;
};

/** 문제 상세 화면의 탭이나 언어가 달라도 같은 문제로 묶습니다. */
function reviewProblemLink(value: string | null) {
  const link = problemLink(value);
  if (!link) return null;

  const url = new URL(link.url);
  if (url.pathname === "/") return null;
  if (url.hostname === "leetcode.com" || url.hostname === "neetcode.io") {
    const path = url.pathname.match(/^\/problems\/[a-z0-9-]+(?=\/|$)/i)?.[0];
    if (!path) return null;
    return { ...link, url: `${url.origin}${path}` };
  }
  return link;
}

/** 같은 문제의 마지막 도장 날짜를 기준으로 추천합니다. */
export function recommendReviewProblems(rows: ReviewStamp[], today: string): ReviewRecommendation[] {
  const todayMs = Date.parse(today);
  const latest = new Map<string, ReviewRecommendation>();

  // 최근 기록부터 살펴봐 오늘 다시 푼 문제도 이전 기록으로 추천되지 않게 합니다.
  const sorted = [...rows].sort((left, right) =>
    right.study_day.localeCompare(left.study_day) ||
    right.created_at.localeCompare(left.created_at) ||
    left.id.localeCompare(right.id),
  );
  for (const stamp of sorted) {
    const daysAgo = (todayMs - Date.parse(stamp.study_day)) / DAY_MS;
    if (daysAgo < 0 || daysAgo > REVIEW_INTERVALS[REVIEW_INTERVALS.length - 1]) continue;
    const link = reviewProblemLink(stamp.problem_url);
    if (!link) continue;
    const previous = latest.get(link.url);
    if (previous) {
      if (!previous.title && stamp.title?.trim()) previous.title = stamp.title.trim();
      continue;
    }
    latest.set(link.url, { ...link, title: stamp.title?.trim() ?? "", daysAgo });
  }

  // 날짜별로 간격의 우선순위를 돌려 매일 푸는 사람도 오래된 문제를 추천받게 합니다.
  const start = Math.floor(todayMs / DAY_MS) % REVIEW_INTERVALS.length;
  const intervals = [...REVIEW_INTERVALS.slice(start), ...REVIEW_INTERVALS.slice(0, start)];
  const candidates = [...latest.values()];
  const buckets = intervals.map((interval) => candidates
    .filter((problem) => problem.daysAgo === interval)
    .sort((left, right) => left.url.localeCompare(right.url)));

  // 서로 다른 간격을 우선 추천하고, 후보가 한 간격에만 있으면 나머지를 채웁니다.
  const first = buckets.flatMap((bucket) => bucket.slice(0, 1));
  const rest = buckets.flatMap((bucket) => bucket.slice(1));
  return [...first, ...rest].slice(0, MAX_RECOMMENDATIONS);
}

export async function queryReviewRecommendations(supabase: SupabaseClient, userId: string, today: string) {
  const oldestDay = new Date(Date.parse(today) - REVIEW_INTERVALS[REVIEW_INTERVALS.length - 1] * DAY_MS)
    .toISOString().slice(0, 10);
  const rows: ReviewStamp[] = [];

  // 추천 날짜 사이의 기록과 오늘 기록도 읽어 더 최근에 푼 문제를 제외합니다.
  // 풀이 코드까지 가져올 필요는 없습니다.
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase.from("profile_stamps")
      .select("id, title, problem_url, study_day, created_at")
      .eq("user_id", userId)
      .eq("kind", "CODING")
      .not("problem_url", "is", null)
      .gte("study_day", oldestDay)
      .lte("study_day", today)
      .order("study_day", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + PAGE_SIZE - 1);
    // 마지막 페이지가 정확히 찼다면 다음 범위는 비어 있을 수 있습니다.
    if (offset > 0 && error?.code === "PGRST103") break;
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  return recommendReviewProblems(rows, today);
}

export async function getReviewRecommendations(supabase: SupabaseClient, userId: string, today: string) {
  return await queryReviewRecommendations(supabase, userId, today) ?? [];
}
