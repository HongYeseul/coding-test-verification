import type { SupabaseClient } from "@supabase/supabase-js";

import { getReviewRecommendations } from "@/lib/profile-review";
import { studyToday } from "@/lib/study-day";

export async function ProfileReview({ supabase, userId }: {
  supabase: SupabaseClient;
  userId: string;
}) {
  const problems = await getReviewRecommendations(supabase, userId, studyToday());
  if (problems.length === 0) return null;

  return (
    <section id="profile-review" aria-labelledby="profile-review-title" className="mb-5 scroll-mt-4 rounded-surface border border-line bg-surface p-4 sm:p-5">
      <h2 id="profile-review-title">다시 풀어볼까요?</h2>
      <p className="mt-1 text-sm text-sub">이전에 풀었던 문제를 추천합니다.</p>
      <ul className="mt-3 divide-y divide-line">
        {problems.map(({ url, title, platform, daysAgo }) => (
          <li key={url} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 last:pb-0">
            <div className="min-w-0 flex-1 basis-36">
              <p className="wrap-anywhere font-semibold">{title || url}</p>
              <p className="mt-1 text-[13px] text-sub">{platform} · {daysAgo}일 전</p>
            </div>
            <a href={url} target="_blank" rel="noreferrer" className="btn shrink-0" aria-label={`${title || url} 다시 풀기 (새 탭)`}>
              다시 풀기 <span aria-hidden="true">↗</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
