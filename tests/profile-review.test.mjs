import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

import { getReviewRecommendations, recommendReviewProblems } from "../src/lib/profile-review.ts";
import { studyToday } from "../src/lib/study-day.ts";

const today = "2026-12-24";
const twoSum = "https://leetcode.com/problems/two-sum";
const baekjoon = "https://acmicpc.net/problem/1000";

function stamp(url, daysAgo, overrides = {}) {
  const day = new Date(Date.parse(today) - daysAgo * 86_400_000).toISOString().slice(0, 10);
  return {
    id: `${url}-${day}`,
    title: "문제",
    problem_url: url,
    study_day: day,
    created_at: `${day}T10:00:00Z`,
    ...overrides,
  };
}

test("마지막 풀이 날짜부터 1, 3, 7, 14, 30일이 된 문제만 추천한다", () => {
  for (const daysAgo of [1, 3, 7, 14, 30]) {
    assert.deepEqual(recommendReviewProblems([stamp(twoSum, daysAgo)], today), [
      { url: twoSum, platform: "LeetCode", title: "문제", daysAgo },
    ]);
  }
  for (const daysAgo of [-1, 0, 2, 4, 8, 15, 29, 31]) {
    assert.deepEqual(recommendReviewProblems([stamp(twoSum, daysAgo)], today), []);
  }
});

test("같은 문제는 마지막 도장 날짜로만 추천하고 오늘 다시 풀면 제외한다", () => {
  const earlier = stamp(`${twoSum}/description/?envType=daily`, 7);
  const latest = stamp(`${twoSum}/`, 1, { title: "새 제목" });
  assert.deepEqual(recommendReviewProblems([earlier, latest], today), [
    { url: twoSum, platform: "LeetCode", title: "새 제목", daysAgo: 1 },
  ]);
  assert.deepEqual(recommendReviewProblems([earlier, stamp(twoSum, 2)], today), []);
  assert.deepEqual(recommendReviewProblems([earlier, latest, stamp(`${twoSum}/submissions`, 0)], today), []);
});

test("같은 날 여러 번 남긴 기록과 URL의 쿼리·끝 슬래시는 하나로 묶는다", () => {
  const stamps = [
    stamp("https://www.acmicpc.net/problem/1000/?lang=python", 3, { title: "예전 제목" }),
    stamp(baekjoon, 3, { created_at: "2026-12-21T11:00:00Z", title: "최근 제목" }),
    stamp("https://neetcode.io/problems/duplicate-integer/question?list=neetcode150", 7),
    stamp("https://neetcode.io/problems/duplicate-integer", 7),
  ];
  const recommendations = recommendReviewProblems(stamps, today);
  assert.equal(recommendations.length, 2);
  assert.deepEqual(recommendations.find((problem) => problem.url === baekjoon), {
    url: baekjoon, platform: "백준", title: "최근 제목", daysAgo: 3,
  });
  assert.ok(recommendations.some((problem) => problem.url === "https://neetcode.io/problems/duplicate-integer"));
});

test("문제 링크가 없거나 허용하지 않는 주소는 추천하지 않는다", () => {
  assert.deepEqual(recommendReviewProblems([
    stamp(null, 1),
    stamp("https://example.com/problem/1", 3),
    stamp("javascript:alert(1)", 7),
    stamp("https://leetcode.com", 14),
  ], today), []);
});

test("같은 날에는 순서가 달라도 추천이 같고 최대 두 개만 보여준다", () => {
  const stamps = [1, 3, 7, 14, 30].flatMap((daysAgo) => [1, 2].map((id) =>
    stamp(`https://acmicpc.net/problem/${daysAgo}${id}`, daysAgo),
  ));
  const recommendations = recommendReviewProblems(stamps, today);
  assert.equal(recommendations.length, 2);
  assert.notEqual(recommendations[0].daysAgo, recommendations[1].daysAgo);
  assert.deepEqual(recommendReviewProblems([...stamps].reverse(), today), recommendations);
});

test("한 간격에만 문제가 여러 개 있어도 두 개까지 추천한다", () => {
  assert.equal(recommendReviewProblems([1, 2, 3].map((id) =>
    stamp(`https://acmicpc.net/problem/${id}`, 3),
  ), today).length, 2);
});

test("추천 날짜의 경계는 한국시간 새벽 3시다", () => {
  const rows = [stamp(twoSum, 1)];
  const before = studyToday(new Date("2026-12-23T17:59:59Z"));
  const after = studyToday(new Date("2026-12-23T18:00:00Z"));
  assert.deepEqual(recommendReviewProblems(rows, before), []);
  assert.equal(recommendReviewProblems(rows, after)[0].daysAgo, 1);
});

function mockSupabase(pages) {
  const calls = [];
  const client = {
    from(table) {
      const filters = [["from", table]];
      const query = {};
      for (const method of ["select", "eq", "not", "gte", "lte", "order"]) {
        query[method] = (...args) => {
          filters.push([method, ...args]);
          return query;
        };
      }
      query.range = (...args) => {
        filters.push(["range", ...args]);
        calls.push(filters);
        return Promise.resolve(pages.shift());
      };
      return query;
    },
  };
  return { client, calls };
}

test("개인 코딩 기록만 최근 30일 범위로 조회하고 풀이 코드는 요청하지 않는다", async () => {
  const { client, calls } = mockSupabase([{ data: [stamp(twoSum, 3)], error: null }]);
  assert.equal((await getReviewRecommendations(client, "my-user", today))[0].daysAgo, 3);
  assert.deepEqual(calls, [[
    ["from", "profile_stamps"],
    ["select", "id, title, problem_url, study_day, created_at"],
    ["eq", "user_id", "my-user"],
    ["eq", "kind", "CODING"],
    ["not", "problem_url", "is", null],
    ["gte", "study_day", "2026-11-24"],
    ["lte", "study_day", today],
    ["order", "study_day", { ascending: false }],
    ["order", "created_at", { ascending: false }],
    ["order", "id"],
    ["range", 0, 499],
  ]]);
});

test("기록이 여러 페이지에 있어도 가장 최근 풀이를 기준으로 추천한다", async () => {
  const fullPage = Array.from({ length: 500 }, (_, id) => stamp(twoSum, 0, { id: String(id) }));
  const { client, calls } = mockSupabase([
    { data: fullPage, error: null },
    { data: [stamp(twoSum, 3), stamp(baekjoon, 7)], error: null },
  ]);
  const recommendations = await getReviewRecommendations(client, "my-user", today);
  assert.deepEqual(recommendations.map((problem) => problem.url), [baekjoon]);
  assert.deepEqual(calls[1].at(-1), ["range", 500, 999]);
});

test("추천 조회에 실패해도 나머지 프로필 화면을 유지할 수 있도록 빈 목록을 반환한다", async () => {
  const { client } = mockSupabase([{ data: null, error: { message: "조회 오류" } }]);
  assert.deepEqual(await getReviewRecommendations(client, "my-user", today), []);
});

test("마지막 페이지가 정확히 500개여도 추천을 유지한다", async () => {
  const fullPage = Array.from({ length: 500 }, (_, id) => stamp(twoSum, 3, { id: String(id) }));
  const { client } = mockSupabase([
    { data: fullPage, error: null },
    { data: null, error: { code: "PGRST103" } },
  ]);
  assert.equal((await getReviewRecommendations(client, "my-user", today))[0].daysAgo, 3);
});

function loadReviewComponent() {
  const source = readFileSync(new URL("../src/components/profile-review.tsx", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const require = createRequire(import.meta.url);
  const exports = {};
  new Function("require", "exports", compiled)((name) => {
    if (name === "@/lib/profile-review") return { getReviewRecommendations };
    if (name === "@/lib/study-day") return { studyToday: () => today };
    return require(name);
  }, exports);
  return exports.ProfileReview;
}

test("추천 카드는 플랫폼과 날짜만 표시하고 문제를 새 탭으로 연다", async () => {
  const ProfileReview = loadReviewComponent();
  const { client } = mockSupabase([{ data: [stamp(baekjoon, 3, { title: "A+B" })], error: null }]);
  const markup = renderToStaticMarkup(await ProfileReview({ supabase: client, userId: "my-user" }));
  assert.match(markup, /다시 풀어볼까요\?/);
  assert.match(markup, /백준 · 3일 전/);
  assert.doesNotMatch(markup, /3일 전 풀이/);
  assert.match(markup, /href="https:\/\/acmicpc\.net\/problem\/1000" target="_blank"/);
});

test("추천할 문제가 없으면 카드 자체를 표시하지 않는다", async () => {
  const ProfileReview = loadReviewComponent();
  const { client } = mockSupabase([{ data: [], error: null }]);
  assert.equal(await ProfileReview({ supabase: client, userId: "my-user" }), null);
});
