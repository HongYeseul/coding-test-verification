import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { problemLink, PROBLEM_URL_ERROR } from "@/lib/proof-input";
import { createProofRecord, MAX_SOLUTION_CODE_LENGTH, UUID_PATTERN } from "@/lib/proof-record";
import {
  getSupabaseConfig,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

/**
 * 확장 프로그램이 인증 기록을 등록하는 창구입니다.
 * 화면은 서버 액션을 쓰지만 그 주소는 빌드마다 바뀌므로 확장은 이 경로를 씁니다.
 * 쿠키는 보지 않고 Bearer 토큰만 받습니다.
 */
function corsHeaders(origin: string | null) {
  // 확장 오리진은 설치할 때마다 아이디가 달라 목록으로 고정할 수 없습니다.
  // 대신 쿠키를 전혀 쓰지 않아, 토큰이 없는 요청은 오리진과 무관하게 거절됩니다.
  const allowed = origin?.startsWith("chrome-extension://") ? origin : null;
  return {
    ...(allowed ? { "Access-Control-Allow-Origin": allowed } : {}),
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export async function OPTIONS(request: Request) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request.headers.get("origin")),
  });
}

export async function POST(request: Request) {
  const headers = {
    ...corsHeaders(request.headers.get("origin")),
    "Content-Type": "application/json",
    "Cache-Control": "private, no-store",
  };
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers });

  if (!isSupabaseConfigured())
    return json({ error: "서버 설정이 끝나지 않았습니다." }, 503);

  const token = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (!token) return json({ error: "로그인이 필요합니다." }, 401);

  const config = getSupabaseConfig();
  const supabase = createSupabaseClient(config.url, config.publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  // 확장이 보낸 토큰은 믿을 수 없으므로 Auth 서버에 직접 확인합니다.
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user)
    return json({ error: "로그인이 만료됐습니다. 다시 로그인해주세요." }, 401);

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return json({ error: "요청 형식을 확인해주세요." }, 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "요청 형식을 확인해주세요." }, 400);
  }
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  if (body.destination === "profile") {
    const key = text(body.recordKey).trim();
    const title = text(body.title).trim();
    const code = text(body.solutionCode).trim();
    const link = problemLink(text(body.problemUrl));
    if (!link) return json({ error: PROBLEM_URL_ERROR }, 400);
    if (!UUID_PATTERN.test(key) || !title || title.length > 160 || !code || code.length > MAX_SOLUTION_CODE_LENGTH)
      return json({ error: "문제와 풀이 코드를 확인해주세요." }, 400);
    const result = await supabase.rpc("create_coding_profile_stamp", {
      target_key: key,
      target_title: title,
      target_url: link.url,
      target_code: code,
    });
    if (result.error) return json({ error: "도장을 찍지 못했습니다. 다시 시도해주세요." }, 500);
    return json(result.data, 201);
  }

  // 이전 확장은 선택한 그룹으로 보내는 기존 요청 형식을 사용합니다.
  // 확장은 기록값을 숫자로도 문자열로도 보낼 수 있습니다. 없으면 null입니다.
  const minutes = (value: unknown) => {
    const parsed =
      typeof value === "number"
        ? value
        : typeof value === "string" && value.trim()
          ? Number(value.trim())
          : null;
    return parsed !== null && Number.isFinite(parsed) ? parsed : null;
  };

  const result = await createProofRecord(supabase, data.user.id, {
    groupId: text(body.groupId),
    evidencePath: text(body.evidencePath),
    recordKey: text(body.recordKey),
    title: text(body.title),
    problemUrl: text(body.problemUrl),
    solutionCode: text(body.solutionCode),
    tags: text(body.tags),
    recordMinutes: minutes(body.recordMinutes),
    // 확장은 착석 도장을 찍지 않습니다. 값이 없으면 그냥 기록 하나입니다.
    startMinutes: minutes(body.startMinutes),
  });
  if (result.error) return json({ error: result.error }, 400);
  return json({ autoApproved: Boolean(result.autoApproved) }, 201);
}
