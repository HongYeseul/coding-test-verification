import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { githubHandle } from "../src/lib/profile.ts";
import { isRecordKind } from "../src/lib/record-goal.ts";
import { isActivityKind } from "../src/lib/group-activity.ts";
import { studyToday } from "../src/lib/study-day.ts";

async function renderGroup(
  t,
  {
    status = "ACTIVE",
    role = "OWNER",
    proofs = [],
    searchParams = {},
    profiles = [
      { id: "user", display_name: "멤버", github_login: "member", bio: null },
    ],
    overview = null,
    isCodingStudy = true,
    requiresPhoto = true,
  } = {},
) {
  const calls = [];
  const rpcCalls = [];
  const supabase = {
    from(table) {
      const filters = [];
      let single = false;
      const order = [];
      let columns = "";
      let countMode;
      let range = null;
      const query = {
        select(selected, options) {
          columns = selected ?? "";
          countMode = options?.count;
          return query;
        },
        eq(...args) {
          filters.push(["eq", ...args]);
          return query;
        },
        neq(...args) {
          filters.push(["neq", ...args]);
          return query;
        },
        in(...args) {
          filters.push(["in", ...args]);
          return query;
        },
        not(...args) {
          filters.push(["not", ...args]);
          return query;
        },
        gt() {
          return query;
        },
        gte(...args) {
          filters.push(["gte", ...args]);
          return query;
        },
        lt(...args) {
          filters.push(["lt", ...args]);
          return query;
        },
        order(...args) {
          order.push(args);
          return query;
        },
        range(from, to) {
          range = [from, to];
          return query;
        },
        limit() {
          return query;
        },
        maybeSingle() {
          single = true;
          return query;
        },
        then(resolve, reject) {
          calls.push({ table, filters, single, columns, order, countMode, range });
          const rows = {
            groups: {
              id: "group",
              slug: "study",
              name: "스터디",
              is_coding_study: isCodingStudy,
              requires_photo: requiresPhoto,
              viewer_membership: status ? [{ role, status, goal_minutes: null }] : [],
            },
            group_members: single
              ? { role, status }
              : [{ user_id: "user", role, status, profile: profiles.find((profile) => profile.id === "user") ?? null }],
            proofs,
            profiles,
            proof_reviews: [],
            proof_cheers: [],
            platform_accounts: [],
            group_invite_codes: null,
          };
          const data = rows[table];
          if (range && range[0] > 0 && range[0] >= data.length) {
            return Promise.resolve({ data: null, error: { code: "PGRST103" }, status: 416 })
              .then(resolve, reject);
          }
          return Promise.resolve({
            data: range ? data.slice(range[0], range[1] + 1) : data,
            count: countMode === "exact" ? data.length : null,
            error: null,
          }).then(resolve, reject);
        },
      };
      return query;
    },
    rpc(name, args) {
      rpcCalls.push({ name, args });
      // 활동 목록은 배열입니다. 현황판과 모양이 달라 따로 돌려줍니다.
      if (name === "get_group_activity")
        return Promise.resolve({ data: [], error: null });
      // 웹훅은 켜졌는지만 돌려주는 불리언입니다.
      if (name === "has_group_webhook")
        return Promise.resolve({ data: false, error: null });
      return Promise.resolve(overview).then((data) => ({ data, error: null }));
    },
  };
  globalThis.__groupPageImports = {
    githubHandle,
    isRecordKind,
    isActivityKind,
    studyToday,
    requireUser: async () => ({ supabase, user: { id: "user" } }),
    redirect(path) {
      throw Error(`redirect:${path}`);
    },
    notFound() {
      throw Error("not found");
    },
  };
  t.after(() => {
    delete globalThis.__groupPageImports;
  });
  const source = readFileSync(
    new URL("../src/app/groups/[slug]/page.tsx", import.meta.url),
    "utf8",
  ).replace(/import[\s\S]*?from\s+["'][^"']+["'];/g, "");
  const compiled = ts.transpileModule(
    `
    const { requireUser, redirect, notFound, githubHandle, isRecordKind, isActivityKind, studyToday } = globalThis.__groupPageImports;
    const React = { createElement: (type, props, ...children) => ({ type, props, children }) };
    const Link='a', ProofForm='form', StatusMessage='div', GroupOverview='section', GroupActivity='div', InvitePopover='div', GroupProblems='section', GroupSettingsDialog='div', DiscordMark='svg', AppShell='main', ProofRecordList='div', ProofFilterForm='form';
    const problemLink=(value)=>value ? { url: value, platform: '플랫폼' } : null;
    const approveMembershipAction=()=>{}, rotateInviteCodeAction=()=>{}, setMemberRoleAction=()=>{}, deleteProofAction=()=>{}, reviewProofAction=()=>{};
    const firstQueryValue=(value)=>value, getSiteUrl=()=>"https://example.invalid";
    ${source}
  `,
    {
      compilerOptions: {
        jsx: ts.JsxEmit.React,
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  const page = await import(
    `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}#${t.name}`
  );
  const render = () =>
    page.default({
      params: Promise.resolve({ slug: "study" }),
      searchParams: Promise.resolve(searchParams),
    });
  return { calls, rpcCalls, render };
}

function weekOverview({
  weekStart = "2026-08-31",
  currentWeekStart = "2026-09-07",
} = {}) {
  return {
    today: "2026-09-07",
    weekStart,
    weekEnd: "2026-09-06",
    currentWeekStart,
    firstWeekStart: "2026-08-24",
    days: [],
    members: [],
  };
}

test("그룹과 내 멤버십을 한 번에 조회하고 활성 여부를 확인한다", async (t) => {
  const { calls, render } = await renderGroup(t);
  const page = await render();
  assert.equal(page.props.showReviewIntro, true);
  const groupCall = calls[0];
  assert.equal(groupCall.table, "groups");
  assert.match(groupCall.columns, /viewer_membership:group_members!/);
  assert.deepEqual(groupCall.filters, [
    ["eq", "slug", "study"],
    ["eq", "viewer_membership.user_id", "user"],
  ]);
});

test("멤버 목록과 프로필을 함께 조회한다", async (t) => {
  const { calls, render } = await renderGroup(t);
  await render();
  const membershipCall = calls.find((c) => c.table === "group_members");
  assert.match(membershipCall.columns, /profile:profiles!group_members_user_id_fkey\(id, display_name, bio, github_login, avatar_url\)/);
  assert.equal(calls.some((c) => c.table === "profiles"), false);
});

test("기본 화면의 기록과 초대코드는 현황판 응답을 기다리지 않는다", async (t) => {
  let resolveOverview;
  const overview = new Promise((resolve) => { resolveOverview = resolve; });
  const { calls, rpcCalls, render } = await renderGroup(t, { overview });
  const pending = render();
  try {
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(rpcCalls.some((call) => call.name === "get_group_overview"));
    assert.ok(calls.some((call) => call.countMode === "exact"));
    assert.ok(calls.some((call) => call.table === "group_invite_codes"));
    assert.ok(calls.some(isProblemQuery));
  } finally {
    resolveOverview(weekOverview());
    await pending;
  }
  assert.equal(calls.length + rpcCalls.length, 8);
});

test("주간 기간 필터는 현황판의 확정된 주를 기다린다", async (t) => {
  let resolveOverview;
  const overview = new Promise((resolve) => { resolveOverview = resolve; });
  const { calls, render } = await renderGroup(t, {
    overview,
    searchParams: { proofPeriod: "week" },
  });
  const pending = render();
  try {
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(calls.some(isProblemQuery));
    assert.equal(calls.some((call) => call.countMode === "exact"), false);
  } finally {
    resolveOverview(weekOverview());
    await pending;
  }
  assert.ok(calls.some((call) => call.countMode === "exact"));
});

test("플랫폼 기록이 없으면 플랫폼 계정 조회를 생략한다", async (t) => {
  const { calls, render } = await renderGroup(t);
  await render();
  assert.equal(
    calls.some((c) => c.table === "platform_accounts"),
    false,
  );
});

for (const status of ["PENDING", "REVOKED", null]) {
  test(`활성 멤버십이 없으면 그룹 본문 조회 전에 차단한다 (${status})`, async (t) => {
    const { calls, rpcCalls, render } = await renderGroup(t, { status });
    await assert.rejects(render, /redirect:\/dashboard/);
    assert.deepEqual(calls.map((c) => c.table), ["groups"]);
    assert.deepEqual(rpcCalls, []);
  });
}

test("일반 멤버는 초대코드와 웹훅을 조회하지 않는다", async (t) => {
  const { calls, rpcCalls, render } = await renderGroup(t, { role: "MEMBER" });
  await render();
  assert.equal(
    calls.some((c) => c.table === "group_invite_codes"),
    false,
  );
  assert.equal(rpcCalls.some((call) => call.name === "has_group_webhook"), false);
  assert.equal(calls.length + rpcCalls.length, 6);
});

test("현재 페이지의 플랫폼 계정, 검수, 응원을 함께 조회하고 표시한다", async (t) => {
  const { calls, render } = await renderGroup(t, {
    proofs: [
      {
        id: "proof",
        user_id: "user",
        platform_account_id: "account",
        problem_key: "problem",
        accepted_at: "2026-09-05T00:00:00Z",
        verification_status: "MANUAL_REVIEWED",
        account: { platform: "LEETCODE", handle: "member" },
        review: { decision: "APPROVED", note: "좋아요" },
        cheers: [{ user_id: "user" }],
      },
    ],
  });
  const tree = await render();
  const proofQuery = calls.find((c) => c.countMode === "exact");
  assert.match(proofQuery.columns, /account:platform_accounts!/);
  assert.match(proofQuery.columns, /review:proof_reviews!/);
  assert.match(proofQuery.columns, /cheers:proof_cheers!/);
  assert.equal(calls.some((c) => ["platform_accounts", "proof_reviews", "proof_cheers"].includes(c.table)), false);
  const record = findNode(tree, (node) => Array.isArray(node.props?.records)).props.records[0];
  assert.equal(record.source, "LeetCode member");
  assert.equal(record.reviewLabel, "승인");
  assert.equal(record.reviewNote, "좋아요");
  assert.deepEqual(record.cheerNames, ["멤버"]);
  assert.equal(record.cheered, true);
});

test("현황판 조건을 풀이 기록 서버 조회에 적용한다", async (t) => {
  const { calls, render } = await renderGroup(t, {
    searchParams: {
      proofMember: "user",
      proofStatus: "pending",
      proofDate: "2026-09-05",
    },
  });
  await render();
  const proofQuery = calls.find((call) => call.countMode === "exact");
  assert.deepEqual(proofQuery.filters, [
    ["eq", "group_id", "group"],
    ["eq", "user_id", "user"],
    ["eq", "verification_status", "PENDING"],
    ["gte", "created_at", "2026-09-04T18:00:00.000Z"],
    ["lt", "created_at", "2026-09-05T18:00:00.000Z"],
  ]);
});

test("이름 검색은 일치하는 활성 사용자만 조회한다", async (t) => {
  const { calls, render } = await renderGroup(t, {
    searchParams: { proofQuery: "멤" },
  });
  await render();
  const proofQuery = calls.find((call) => call.countMode === "exact");
  assert.deepEqual(proofQuery.filters, [
    ["eq", "group_id", "group"],
    ["in", "user_id", ["user"]],
  ]);
});

// 문제 목록은 기록 목록과 달리 필터와 무관하게 항상 조회합니다.
function isProblemQuery(call) {
  return (
    call.table === "proofs" &&
    call.filters.some(
      ([operator, column]) => operator === "not" && column === "problem_url",
    )
  );
}

test("일치하지 않는 사용자 검색은 풀이 기록을 조회하지 않는다", async (t) => {
  const { calls, render } = await renderGroup(t, {
    searchParams: { proofQuery: "없는 사용자" },
  });
  await render();
  assert.equal(
    calls.some((call) => call.table === "proofs" && !isProblemQuery(call)),
    false,
  );
});

test("문제 목록은 기록 필터와 무관하게 그룹 전체의 링크를 조회한다", async (t) => {
  const { calls, render } = await renderGroup(t, {
    searchParams: { proofQuery: "없는 사용자", proofStatus: "rejected" },
  });
  await render();
  assert.deepEqual(calls.find(isProblemQuery).filters, [
    ["eq", "group_id", "group"],
    ["not", "problem_url", "is", null],
    [
      "in",
      "verification_status",
      ["PENDING", "AUTO_APPROVED", "MANUAL_REVIEWED", "API_VERIFIED"],
    ],
  ]);
});

test("코딩 테스트 스터디가 아니면 문제 목록과 제목을 조회하지 않는다", async (t) => {
  const { calls, render } = await renderGroup(t, { isCodingStudy: false });
  await render();
  assert.equal(calls.find(isProblemQuery), undefined);
  assert.equal(
    calls.find((call) => call.table === "group_problem_titles"),
    undefined,
  );
});

test("코딩 테스트 스터디에서는 최근 활동을 조회하지 않는다", async (t) => {
  // 오른쪽 칸이 푼 문제 목록으로 이미 차 있어 화면에 없는 목록입니다.
  const coding = await renderGroup(t);
  await coding.render();
  assert.equal(
    coding.rpcCalls.find((call) => call.name === "get_group_activity"),
    undefined,
  );
});

test("코딩 테스트 스터디가 아니면 최근 활동을 조회한다", async (t) => {
  const plain = await renderGroup(t, { isCodingStudy: false });
  await plain.render();
  assert.deepEqual(
    plain.rpcCalls.find((call) => call.name === "get_group_activity")?.args,
    { target_group_id: "group", target_limit: 20 },
  );
});

test("선택한 주를 현황판 조회 인자로 넘긴다", async (t) => {
  const { rpcCalls, render } = await renderGroup(t, {
    searchParams: { week: "2026-09-02" },
    overview: weekOverview(),
  });
  await render();
  // 화면이 부르는 함수가 늘어도 깨지지 않도록 현황판 호출만 집어 봅니다.
  assert.deepEqual(
    rpcCalls.find((call) => call.name === "get_group_overview"),
    {
      name: "get_group_overview",
      args: { target_group_id: "group", target_week_start: "2026-09-02" },
    },
  );
});

test("형식이 잘못된 주는 현황판 조회에서 무시한다", async (t) => {
  const { rpcCalls, render } = await renderGroup(t, {
    searchParams: { week: "2026-9-2" },
    overview: weekOverview({ weekStart: "2026-09-07" }),
  });
  await render();
  assert.equal(rpcCalls[0].args.target_week_start, null);
});

test("주간 기간 필터는 선택한 주의 마지막 날까지만 조회한다", async (t) => {
  const { calls, render } = await renderGroup(t, {
    searchParams: { week: "2026-08-31", proofPeriod: "week" },
    overview: weekOverview(),
  });
  await render();
  const proofQuery = calls.find((call) => call.countMode === "exact");
  assert.deepEqual(proofQuery.filters, [
    ["eq", "group_id", "group"],
    ["gte", "created_at", "2026-08-30T18:00:00.000Z"],
    ["lt", "created_at", "2026-09-06T18:00:00.000Z"],
  ]);
});

test("이번 주를 보는 중에는 주소에 주를 남기지 않는다", async (t) => {
  const { render } = await renderGroup(t, {
    overview: weekOverview({ weekStart: "2026-09-07" }),
  });
  const tree = await render();
  assert.equal(findOverview(tree).props.proofFilterQuery, "");
});

test("과거 주에서도 적용한 필터를 주간 이동 링크에 유지한다", async (t) => {
  const { render } = await renderGroup(t, {
    searchParams: { week: "2026-08-31", proofStatus: "pending" },
    overview: weekOverview(),
  });
  const tree = await render();
  assert.equal(
    findOverview(tree).props.proofFilterQuery,
    "proofStatus=pending",
  );
});

test("풀이 기록은 10개씩 조회하고 페이지 링크에 필터를 유지한다", async (t) => {
  const proofs = Array.from({ length: 23 }, (_, index) => ({
    id: `proof-${index}`,
    user_id: "user",
    accepted_at: "2026-09-05T00:00:00Z",
    verification_status: "PENDING",
  }));
  const { calls, render } = await renderGroup(t, {
    proofs,
    searchParams: {
      week: "2026-08-31",
      proofMember: "user",
      proofStatus: "pending",
      proofDate: "2026-09-05",
      proofPage: "2",
    },
    overview: weekOverview(),
  });
  const tree = await render();
  const proofQuery = calls.find((call) => call.table === "proofs" && !isProblemQuery(call));
  assert.equal(proofQuery.countMode, "exact");
  assert.deepEqual(proofQuery.range, [10, 19]);
  assert.deepEqual(proofQuery.order, [
    ["accepted_at", { ascending: false }],
    ["id", { ascending: false }],
    ["created_at", { referencedTable: "cheers" }],
  ]);

  const recordList = findNode(tree, (node) => Array.isArray(node.props?.records));
  assert.equal(recordList.props.records.length, 10);
  assert.equal(recordList.props.records[0].id, "proof-10");
  const nav = findNode(tree, (node) => node.props?.["aria-label"] === "기록 페이지");
  const urls = nav.children.filter((child) => child.type === "a")
    .map((child) => new URL(child.props.href, "https://example.invalid"));
  const filters = "proofMember=user&proofStatus=pending&proofDate=2026-09-05";
  assert.deepEqual(urls.map((url) => url.search), [
    `?${filters}&week=2026-08-31`,
    `?${filters}&proofPage=3&week=2026-08-31`,
  ]);
  assert.ok(urls.every((url) => url.hash === "#proof-records"));
});

test("기록이 줄어 요청한 페이지가 없어지면 필터를 유지한 채 첫 페이지로 이동한다", async (t) => {
  const { render } = await renderGroup(t, {
    searchParams: { proofStatus: "pending", proofPage: "2" },
  });
  await assert.rejects(render, /redirect:\/groups\/study\?proofStatus=pending#proof-records/);
});

function findOverview(node) {
  return findNode(node, (entry) => entry.type === "section" && entry.props?.data);
}

function findNode(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  const children = [
    ...(Array.isArray(node.children) ? node.children : []),
    ...(Array.isArray(node.props?.children) ? node.props.children : []),
  ];
  for (const child of children.flat(Infinity)) {
    const found = findNode(child, predicate);
    if (found) return found;
  }
  return null;
}
