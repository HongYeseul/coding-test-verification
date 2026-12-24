import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

import { reviewIntroKey, reviewIntroCheckedDay, reviewIntroStatus, shouldCheckReviewIntro, REVIEW_INTRO_DISMISSED } from "../src/lib/review-intro.ts";

test("복습 안내는 사용자별로 저장하며 출시일과 관계없이 처음 접속한 사용자에게 표시할 수 있다", () => {
  assert.notEqual(reviewIntroKey("first"), reviewIntroKey("second"));
  assert.equal(shouldCheckReviewIntro(null, "2026-12-24"), true);
  assert.equal(shouldCheckReviewIntro(null, "2027-02-01"), true);
});

test("한번 닫은 안내는 시간이 지나도 다시 확인하지 않는다", () => {
  assert.equal(shouldCheckReviewIntro(REVIEW_INTRO_DISMISSED, "2026-12-24"), false);
  assert.equal(shouldCheckReviewIntro(REVIEW_INTRO_DISMISSED, "2027-12-24"), false);
});

test("오늘 후보가 없던 사용자에게는 같은 날 재조회하지 않고 다음날 다시 확인한다", () => {
  const saved = reviewIntroCheckedDay("2026-12-24");
  assert.equal(shouldCheckReviewIntro(saved, "2026-12-24"), false);
  assert.equal(shouldCheckReviewIntro(saved, "2026-12-25"), true);
});

test("오늘 확인한 추천 여부는 내 그룹과 그룹 상세를 이동해도 재사용하고 다음날 다시 확인한다", () => {
  assert.equal(reviewIntroStatus(null, null, "2026-12-24"), "check");
  assert.equal(reviewIntroStatus(null, "2026-12-24", "2026-12-24"), "available");
  assert.equal(reviewIntroStatus(null, "2026-12-24", "2026-12-25"), "check");
});

test("안내를 닫았거나 오늘 후보가 없으면 세션에 추천 여부가 남아 있어도 표시하지 않는다", () => {
  assert.equal(reviewIntroStatus(REVIEW_INTRO_DISMISSED, "2026-12-24", "2026-12-24"), "hidden");
  assert.equal(reviewIntroStatus(reviewIntroCheckedDay("2026-12-24"), "2026-12-24", "2026-12-24"), "hidden");
});

function loadRoute({ configured = true, userId = "my-user", authError = null, recommendations = [] } = {}) {
  const source = readFileSync(new URL("../src/app/api/profile/review-intro/route.ts", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const calls = [];
  const client = {
    auth: { getClaims: async () => ({ data: { claims: { sub: userId } }, error: authError }) },
  };
  const imports = {
    "@/lib/profile-review": {
      queryReviewRecommendations: async (...args) => {
        calls.push(args);
        return recommendations;
      },
    },
    "@/lib/study-day": { studyToday: () => "2026-12-24" },
    "@/lib/supabase/config": { isSupabaseConfigured: () => configured },
    "@/lib/supabase/server": { createClient: async () => client },
  };
  const exports = {};
  new Function("require", "exports", compiled)((name) => imports[name], exports);
  return { GET: exports.GET, calls, client };
}

test("안내 API는 인증된 사용자 ID만 사용하고 추천 여부 이외의 정보를 내려주지 않는다", async () => {
  const { GET, calls, client } = loadRoute({ recommendations: [{ url: "https://acmicpc.net/problem/1000" }] });
  const response = await GET();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { available: true });
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(calls, [[client, "my-user", "2026-12-24"]]);
});

test("미인증 요청은 조회하지 않고 종료한다", async () => {
  const { GET, calls } = loadRoute({ userId: null });
  const response = await GET();
  assert.equal(response.status, 401);
  assert.deepEqual(calls, []);
});

test("추천이 없으면 false이고 조회 오류는 빈 결과와 구분한다", async () => {
  const empty = await loadRoute().GET();
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), { available: false });
  const failed = await loadRoute({ recommendations: null }).GET();
  assert.equal(failed.status, 503);
});
