import { queryReviewRecommendations } from "@/lib/profile-review";
import { studyToday } from "@/lib/study-day";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/** 내 그룹의 안내에 필요한 여부만 반환합니다. 사용자나 문제 정보는 보내지 않습니다. */
export async function GET() {
  const json = (available: boolean, status = 200) => Response.json({ available }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
  if (!isSupabaseConfigured()) return json(false, 503);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string") return json(false, 401);

  const recommendations = await queryReviewRecommendations(supabase, userId, studyToday());
  if (!recommendations) return json(false, 503);
  return json(recommendations.length > 0);
}
