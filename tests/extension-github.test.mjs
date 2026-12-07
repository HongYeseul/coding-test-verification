import test from "node:test";
import assert from "node:assert/strict";

import { protectStorage } from "../extension/storage.js";
import { getSession } from "../extension/auth.js";
import { chooseDestination, recordingConsent, setRecording } from "../extension/proofs.js";
import { CONFIG } from "../extension/config.js";
import {
  chooseRepoByName,
  commitFiles,
  connectGithub,
  createAndChooseRepo,
  GithubError,
  githubState,
  repoNames,
  restoreGithubConnection,
  uploadSolution,
  uploadTarget,
} from "../extension/github.js";

/**
 * 저장소에 올리는 순서를 가짜 GitHub로 검사합니다.
 *
 * 코드와 README는 커밋 하나로 들어가야 하고, 원격 브랜치를 바로 옮기므로 push 단계가
 * 따로 없습니다. 빈 저장소와 그 사이 다른 커밋이 들어온 저장소는 순서가 달라집니다.
 */
const REPO = { owner: "yeseul", name: "algo" };
const BASE = "/repos/yeseul/algo";
const FILES = [
  { path: "프로그래머스/42576. 완주하지 못한 선수/solution.py", content: "print(1)\n" },
  { path: "프로그래머스/42576. 완주하지 못한 선수/README.md", content: "# 완주하지 못한 선수\n" },
];

/**
 * api.github.com을 흉내 냅니다. 무엇을 어떤 순서로 불렀는지 적어 둡니다.
 *   empty    — 커밋이 하나도 없는 저장소
 *   moved    — 브랜치를 옮기려 할 때 그 사이 다른 커밋이 끼어드는 횟수
 *   sameTree — 새로 지은 트리가 지금 트리와 같음(같은 코드로 다시 찍음)
 *   canPush  — 이 저장소에 쓸 권한
 *   status   — 모든 요청을 이 상태로 거절
 *   rejectToken — 이 토큰으로 온 요청만 401로 거절(만료되거나 끊긴 토큰)
 *
 * 브라우저 캐시도 흉내 냅니다. GitHub는 읽기 응답에 `max-age=60`을 붙여, fetch가 cache를
 * 따로 정하지 않으면 1분 안의 같은 GET에 GitHub 대신 처음 받은 응답을 돌려줍니다. 브랜치는
 * 새 커밋의 부모가 지금 끝일 때만 옮겨집니다(fast forward).
 */
function fakeGithub({
  empty = false,
  moved = 0,
  sameTree = false,
  canPush = true,
  status,
  rejectToken,
  repository = {},
} = {}) {
  const calls = [];
  // 커밋마다 트리와 부모를 기억합니다. 캐시에서 옛 끝을 받았을 때도 그 커밋을 읽을 수 있습니다.
  const commits = new Map([["c1", { tree: "t1" }]]);
  let head = empty ? null : { sha: "c1", tree: "t1" };
  let trees = 0;
  const cached = new Map();

  globalThis.fetch = async (url, init = {}) => {
    const method = init.method ?? "GET";
    const path = decodeURI(String(url).replace("https://api.github.com", ""));
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, body, auth: init.headers?.Authorization, cache: init.cache });
    const reply = (code, data) => {
      if (method === "GET" && code === 200 && init.cache !== "no-store")
        cached.set(path, data);
      return new Response(JSON.stringify(data), { status: code });
    };
    // 캐시 방식을 정하지 않은 GET은 1분 안이면 GitHub에 묻지 않고 처음 받은 응답을 씁니다.
    if (method === "GET" && (init.cache ?? "default") === "default" && cached.has(path))
      return new Response(JSON.stringify(cached.get(path)), { status: 200 });

    if (status) return reply(status, { message: "Bad credentials" });
    if (rejectToken && init.headers?.Authorization === `Bearer ${rejectToken}`)
      return reply(401, { message: "Bad credentials" });
    if (method === "GET" && path === BASE)
      return reply(200, {
        full_name: "yeseul/algo",
        visibility: "public",
        default_branch: "main",
        permissions: { push: canPush },
        ...repository,
      });
    if (method === "GET" && path === `${BASE}/git/ref/heads/main`)
      return head
        ? reply(200, { object: { sha: head.sha } })
        : reply(409, { message: "Git Repository is empty." });
    const sha = path.slice(`${BASE}/git/commits/`.length);
    if (method === "GET" && path.startsWith(`${BASE}/git/commits/`) && commits.has(sha))
      return reply(200, { sha, tree: { sha: commits.get(sha).tree } });
    if (method === "PUT" && path.startsWith(`${BASE}/contents/`)) {
      commits.set("c0", { tree: "t0" });
      head = { sha: "c0", tree: "t0" };
      return reply(201, { commit: { sha: "c0" } });
    }
    if (method === "POST" && path === `${BASE}/git/trees`) {
      trees += 1;
      return reply(201, { sha: sameTree ? body.base_tree : `new-tree-${trees}` });
    }
    if (method === "POST" && path === `${BASE}/git/commits`) {
      const made = `new-commit-${trees}`;
      commits.set(made, { tree: body.tree, parent: body.parents[0] });
      return reply(201, { sha: made });
    }
    if (method === "PATCH" && path === `${BASE}/git/refs/heads/main`) {
      if (moved > 0) {
        moved -= 1;
        commits.set("c9", { tree: "t9" });
        head = { sha: "c9", tree: "t9" };
        return reply(422, { message: "Update is not a fast forward" });
      }
      // 새 커밋이 지금 끝 위에 지어지지 않았으면 옮기지 않습니다.
      if (commits.get(body.sha)?.parent !== head.sha)
        return reply(422, { message: "Update is not a fast forward" });
      head = { sha: body.sha, tree: commits.get(body.sha).tree };
      return reply(200, { object: { sha: body.sha } });
    }
    return reply(404, { message: "Not Found" });
  };
  return calls;
}

const steps = (calls) => calls.map((call) => `${call.method} ${call.path}`);

test("코드와 README를 커밋 하나로 올리고 브랜치를 옮긴다", async () => {
  const calls = fakeGithub();
  const result = await commitFiles("gho_token", REPO, FILES, "[프로그래머스] 완주하지 못한 선수");

  assert.deepEqual(result, { branch: "main", sha: "new-commit-1" });
  assert.deepEqual(steps(calls), [
    `GET ${BASE}`,
    `GET ${BASE}/git/ref/heads/main`,
    `GET ${BASE}/git/commits/c1`,
    `POST ${BASE}/git/trees`,
    `POST ${BASE}/git/commits`,
    `PATCH ${BASE}/git/refs/heads/main`,
  ]);
  const [, , , tree, commit, ref] = calls;
  assert.equal(tree.body.base_tree, "t1");
  assert.deepEqual(
    tree.body.tree,
    FILES.map((file) => ({ path: file.path, mode: "100644", type: "blob", content: file.content })),
  );
  assert.deepEqual(commit.body, {
    message: "[프로그래머스] 완주하지 못한 선수",
    tree: "new-tree-1",
    parents: ["c1"],
  });
  assert.deepEqual(ref.body, { sha: "new-commit-1" });
  assert.ok(calls.every((call) => call.auth === "Bearer gho_token"));
});

test("같은 코드로 다시 찍어 트리가 그대로면 커밋하지 않는다", async () => {
  const calls = fakeGithub({ sameTree: true });
  const result = await commitFiles("t", REPO, FILES, "m");

  assert.deepEqual(result, { branch: "main", unchanged: true });
  assert.ok(!steps(calls).includes(`POST ${BASE}/git/commits`));
  assert.ok(!steps(calls).some((step) => step.startsWith("PATCH")));
});

test("빈 저장소는 첫 파일로 브랜치를 틔우고 나머지를 이어 올린다", async () => {
  const calls = fakeGithub({ empty: true });
  const result = await commitFiles("t", REPO, FILES, "m");

  assert.deepEqual(result, { branch: "main", sha: "new-commit-1" });
  const put = calls.find((call) => call.method === "PUT");
  assert.equal(put.path, `${BASE}/contents/${FILES[0].path}`);
  // 내용 API는 base64를 받습니다. 한글 경로와 본문이 UTF-8 그대로 가야 합니다.
  assert.equal(Buffer.from(put.body.content, "base64").toString("utf8"), FILES[0].content);
  const tree = calls.find((call) => call.path === `${BASE}/git/trees`);
  assert.equal(tree.body.base_tree, "t0");
  assert.deepEqual(tree.body.tree.map((entry) => entry.path), [FILES[1].path]);
});

test("그 사이 다른 커밋이 들어와 브랜치가 앞서 나갔으면 한 번 다시 한다", async () => {
  const calls = fakeGithub({ moved: 1 });
  const result = await commitFiles("t", REPO, FILES, "m");

  assert.deepEqual(result, { branch: "main", sha: "new-commit-2" });
  const commits = calls.filter((call) => call.path === `${BASE}/git/commits` && call.method === "POST");
  // 다시 할 때는 새로 앞선 커밋 위에 짓습니다.
  assert.deepEqual(commits.map((call) => call.body.parents), [["c1"], ["c9"]]);
});

test("한 문제를 올리고 1분 안에 다음 문제를 올려도 브랜치 끝을 새로 읽는다", async () => {
  // GitHub 읽기 응답은 max-age=60입니다. 브라우저 캐시를 그대로 쓰면 두 번째 올리기가 방금 옮긴
  // 끝이 아니라 그 전 끝 위에 커밋을 지어 브랜치를 옮기지 못했고, 다시 읽어도 같은 옛 값이라
  // ‘그 사이 저장소가 바뀌어 올리지 못했습니다’로 끝났습니다(0.2.12, 사용자 제보).
  const calls = fakeGithub();
  await commitFiles("t", REPO, FILES, "첫 문제");
  const second = await commitFiles(
    "t",
    REPO,
    [{ path: "LeetCode/two-sum/solution.cpp", content: "x\n" }],
    "다음 문제",
  );

  assert.deepEqual(second, { branch: "main", sha: "new-commit-2" });
  const parents = calls
    .filter((call) => call.path === `${BASE}/git/commits` && call.method === "POST")
    .map((call) => call.body.parents);
  assert.deepEqual(parents, [["c1"], ["new-commit-1"]]);
  // GitHub에 가는 요청은 모두 캐시를 믿지 않고 되묻습니다.
  assert.ok(calls.every((call) => call.cache === "no-cache"));
});

test("두 번 연달아 밀리면 덮어쓰지 않고 멈춘다", async () => {
  fakeGithub({ moved: 2 });
  await assert.rejects(commitFiles("t", REPO, FILES, "m"), (error) => {
    assert.ok(error instanceof GithubError);
    assert.equal(error.status, 422);
    return true;
  });
});

test("쓸 권한이 없는 저장소에는 트리를 짓기 전에 멈춘다", async () => {
  const calls = fakeGithub({ canPush: false });
  await assert.rejects(commitFiles("t", REPO, FILES, "m"), (error) => error.status === 403);
  assert.deepEqual(steps(calls), [`GET ${BASE}`]);
});

/** 확장 설정과 브라우저 세션의 보관 위치를 따로 흉내 냅니다. */
function fakeStorage(initial, { legacy = false } = {}) {
  const local = { ...initial };
  const session = {};
  if (!legacy && local["dojang.github"]) {
    const { token, ...selection } = local["dojang.github"];
    local["dojang.github"] = selection;
    if (token) session["dojang.github"] = { login: selection.login, token };
  }
  const area = (data) => ({
    setAccessLevel: async ({ accessLevel }) => assert.equal(accessLevel, "TRUSTED_CONTEXTS"),
    get: async (keys) => Object.fromEntries(
      [keys].flat().filter((key) => key in data).map((key) => [key, data[key]]),
    ),
    set: async (items) => Object.assign(data, items),
    remove: async (keys) => { for (const key of [keys].flat()) delete data[key]; },
  });
  globalThis.chrome = { storage: { local: area(local), session: area(session) } };
  return { local, session };
}

const SOLUTION = {
  problemUrl: "https://school.programmers.co.kr/learn/courses/30/lessons/42576",
  title: "완주하지 못한 선수",
  language: "python3",
  code: "print(1)",
  tags: "해시",
};

test("올리면 그 문제의 폴더 주소를 돌려준다", async () => {
  fakeStorage({ "dojang.github": { token: "t", login: "yeseul", repo: REPO } });
  fakeGithub();
  const result = await uploadSolution(SOLUTION);

  assert.equal(result.repo, "yeseul/algo");
  assert.equal(result.unchanged, false);
  assert.equal(
    decodeURI(result.url),
    "https://github.com/yeseul/algo/tree/main/프로그래머스/42576. 완주하지 못한 선수",
  );
});

test("GitHub가 토큰을 거절하고 새로 받지도 못하면 토큰만 버리고 다시 연결하게 한다", async () => {
  const store = fakeStorage({ "dojang.github": { token: "t", login: "yeseul", repo: REPO } });
  fakeGithub({ status: 401 });

  // 카드는 reconnect 표시를 보고 ‘다시 올리기’ 대신 ‘GitHub 다시 연결’을 띄웁니다.
  await assert.rejects(uploadSolution(SOLUTION), (error) => {
    assert.match(error.message, /다시 연결/);
    assert.equal(error.reconnect, true);
    return true;
  });
  assert.deepEqual(store.local["dojang.github"], { login: "yeseul", repo: REPO });
  assert.equal(store.session["dojang.github"]?.token ?? null, null);
});

/**
 * 창 없이 토큰을 다시 받는 흐름을 흉내 냅니다. 이미 허락한 앱이면 GitHub가 묻지 않고
 * 돌려보내고(needsClick가 거짓), 무언가 눌러야 하면 크롬이 창 없는 요청을 실패시킵니다.
 * 나머지 GitHub 요청은 fakeGithub이 받습니다.
 */
function fakeQuietSignIn({ login = "yeseul", needsClick = false } = {}) {
  const opened = [];
  globalThis.chrome.identity = {
    getRedirectURL: () => "https://pkpabpnpecgcpakaehojnphgeajoieih.chromiumapp.org/",
    launchWebAuthFlow: async ({ url, interactive }) => {
      opened.push({ url: new URL(url), interactive });
      if (needsClick && !interactive) throw new Error("User interaction required.");
      return "https://pkpabpnpecgcpakaehojnphgeajoieih.chromiumapp.org/?code=auth-code";
    },
  };
  const github = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const address = String(url);
    if (address === `${CONFIG.supabaseUrl}/auth/v1/token?grant_type=pkce`)
      return new Response(
        JSON.stringify({
          access_token: "supabase-access",
          refresh_token: "supabase-refresh",
          expires_in: 3600,
          provider_token: "gho_new",
        }),
        { status: 200 },
      );
    if (address === "https://api.github.com/user")
      return new Response(JSON.stringify({ login }), { status: 200 });
    return github(url, init);
  };
  return opened;
}

test("토큰이 거절되면 창 없이 새 토큰을 받아 한 번 더 올린다", async () => {
  // OAuth 앱에 토큰 만료가 켜져 있으면 8시간 뒤 이렇게 됩니다(2026-09-30 사용자 제보).
  const store = fakeStorage({ "dojang.github": { token: "old", login: "yeseul", repo: REPO } });
  fakeGithub({ rejectToken: "old" });
  const opened = fakeQuietSignIn();

  const result = await uploadSolution(SOLUTION);

  assert.equal(result.repo, "yeseul/algo");
  // 보이지 않는 창으로 한 번만 받았습니다.
  assert.deepEqual(opened.map((flow) => flow.interactive), [false]);
  assert.equal(opened[0].url.searchParams.get("scopes"), "public_repo");
  assert.deepEqual(store.local["dojang.github"], { login: "yeseul", repo: REPO });
  assert.deepEqual(store.session["dojang.github"], { login: "yeseul", token: "gho_new" });
  assert.equal(store.session["dojang.session"].accessToken, "supabase-access");
});

test("재시작 후 여러 제출이 연결 복구를 한 번만 요청한다", async () => {
  const store = fakeStorage({ "dojang.github": { login: "yeseul", repo: REPO } });
  fakeGithub();
  const opened = fakeQuietSignIn();

  const results = await Promise.all([restoreGithubConnection("yeseul"), restoreGithubConnection("yeseul")]);

  assert.deepEqual(results, [true, true]);
  assert.deepEqual(opened.map((flow) => flow.interactive), [false]);
  assert.deepEqual(store.local["dojang.github"], { login: "yeseul", repo: REPO });
  assert.equal(store.session["dojang.github"].token, "gho_new");
  assert.equal(store.session["dojang.session"].accessToken, "supabase-access");
});

test("연결이 풀린 채로 찍어도 창 없이 다시 받아 올린다", async () => {
  const store = fakeStorage({ "dojang.github": { token: null, login: "yeseul", repo: REPO } });
  fakeGithub();
  fakeQuietSignIn();

  // 토큰이 비어 있어도 고른 저장소가 있으면 카드가 올려 봅니다.
  assert.equal(await uploadTarget(), "yeseul/algo");
  assert.equal((await uploadSolution(SOLUTION)).repo, "yeseul/algo");
  assert.equal(store.session["dojang.github"].token, "gho_new");
});

test("github.com에 다른 계정으로 로그인돼 있으면 조용히 받은 토큰을 쓰지 않는다", async () => {
  const store = fakeStorage({ "dojang.github": { token: "old", login: "yeseul", repo: REPO } });
  fakeGithub({ rejectToken: "old" });
  fakeQuietSignIn({ login: "friend" });

  await assert.rejects(uploadSolution(SOLUTION), (error) => error.reconnect === true);
  assert.deepEqual(store.local["dojang.github"], { login: "yeseul", repo: REPO });
  assert.equal(store.session["dojang.github"]?.token ?? null, null);
  // 도장 계정도 바꾸지 않습니다.
  assert.equal(store.session["dojang.session"], undefined);
});

test("창 없이 받을 수 없으면 다시 연결하게 한다", async () => {
  const store = fakeStorage({ "dojang.github": { token: "old", login: "yeseul", repo: REPO } });
  fakeGithub({ rejectToken: "old" });
  const opened = fakeQuietSignIn({ needsClick: true });

  await assert.rejects(uploadSolution(SOLUTION), (error) => error.reconnect === true);
  assert.deepEqual(opened.map((flow) => flow.interactive), [false]);
  assert.deepEqual(store.local["dojang.github"], { login: "yeseul", repo: REPO });
  assert.equal(store.session["dojang.github"]?.token ?? null, null);
});

test("저장소를 연결하지 않았으면 GitHub를 부르지 않는다", async () => {
  fakeStorage({});
  const calls = fakeGithub();

  assert.equal(await uploadTarget(), null);
  await assert.rejects(uploadSolution(SOLUTION), /먼저 연결/);
  assert.equal(calls.length, 0);
});

/**
 * 저장소 연결은 같은 Supabase GitHub 로그인에 권한만 더해 한 번 더 거칩니다.
 * 로그인 창과 토큰 교환, GitHub의 /user를 흉내 냅니다.
 */
function fakeSignIn({
  providerToken = "gho_new",
  scopes = "public_repo, user:email",
  login = "yeseul",
  callback = "https://pkpabpnpecgcpakaehojnphgeajoieih.chromiumapp.org/?code=auth-code",
} = {}) {
  const opened = [];
  globalThis.chrome.identity = {
    getRedirectURL: () => "https://pkpabpnpecgcpakaehojnphgeajoieih.chromiumapp.org/",
    launchWebAuthFlow: async ({ url }) => {
      opened.push(new URL(url));
      return callback;
    },
  };
  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address === `${CONFIG.supabaseUrl}/auth/v1/token?grant_type=pkce`)
      return new Response(
        JSON.stringify({
          access_token: "supabase-access",
          refresh_token: "supabase-refresh",
          expires_in: 3600,
          ...(providerToken ? { provider_token: providerToken } : {}),
        }),
        { status: 200 },
      );
    if (address === "https://api.github.com/user")
      return new Response(JSON.stringify({ login }), {
        status: 200,
        headers: { "X-OAuth-Scopes": scopes },
      });
    return new Response("{}", { status: 404 });
  };
  return { opened };
}

test("연결하면 공개 저장소 쓰기 권한을 청하고 GitHub가 준 토큰을 간직한다", async () => {
  const store = fakeStorage({});
  const { opened } = fakeSignIn();

  assert.deepEqual(await connectGithub(), { login: "yeseul", repo: null });
  assert.equal(opened.length, 1);
  assert.equal(opened[0].searchParams.get("provider"), "github");
  assert.equal(opened[0].searchParams.get("scopes"), "public_repo");
  assert.deepEqual(store.local["dojang.github"], { login: "yeseul", repo: null });
  assert.deepEqual(store.session["dojang.github"], { login: "yeseul", token: "gho_new" });
  // 권한을 더 받으며 새로 받은 도장 세션도 간직합니다.
  assert.equal(store.session["dojang.session"].accessToken, "supabase-access");
});

test("같은 계정으로 다시 연결하면 고른 저장소를 그대로 둔다", async () => {
  const store = fakeStorage({ "dojang.github": { token: null, login: "yeseul", repo: REPO } });
  fakeSignIn();

  assert.deepEqual(await connectGithub(), { login: "yeseul", repo: "yeseul/algo" });
  assert.deepEqual(store.local["dojang.github"], { login: "yeseul", repo: REPO });
  assert.deepEqual(store.session["dojang.github"], { login: "yeseul", token: "gho_new" });
});

test("다른 계정으로 연결하면 저장소를 다시 고르게 한다", async () => {
  const store = fakeStorage({ "dojang.github": { token: null, login: "yeseul", repo: REPO } });
  fakeSignIn({ login: "friend" });

  assert.deepEqual(await connectGithub(), { login: "friend", repo: null });
  assert.equal(store.local["dojang.github"].repo, null);
});

test("저장소 권한이 빠진 토큰이면 연결하지 않는다", async () => {
  const previousSession = { accessToken: "previous", refreshToken: "previous-refresh" };
  const store = fakeStorage({});
  await chrome.storage.session.set({ "dojang.session": previousSession });
  fakeSignIn({ scopes: "user:email, repo:status" });

  await assert.rejects(connectGithub(), /권한을 받지 못했습니다/);
  assert.equal(store.local["dojang.github"], undefined);
  assert.deepEqual(store.session["dojang.session"], previousSession);
});

test("GitHub 토큰이 응답에 없으면 연결하지 않는다", async () => {
  const store = fakeStorage({});
  fakeSignIn({ providerToken: null });

  await assert.rejects(connectGithub(), /GitHub 권한을 받지 못했습니다/);
  assert.equal(store.local["dojang.github"], undefined);
});

/**
 * 카드의 저장소 줄이 background에 부탁하는 일들입니다. 카드는 남의 페이지에 붙어 있으니
 * 토큰을 받지 않고, 보내오는 이름도 믿지 않습니다.
 */
test("카드에 주는 상태에는 토큰이 없다", async () => {
  fakeStorage({ "dojang.github": { token: "secret", login: "yeseul", repo: REPO } });

  assert.deepEqual(await githubState(), {
    connected: true,
    githubLogin: "yeseul",
    repo: "yeseul/algo",
    url: "https://github.com/yeseul/algo",
  });

  fakeStorage({ "dojang.github": { token: null, login: "yeseul", repo: REPO } });
  assert.equal((await githubState()).connected, false);
  assert.equal((await githubState()).repo, "yeseul/algo");

  fakeStorage({});
  assert.deepEqual(await githubState(), { connected: false, githubLogin: null, repo: null, url: null });
});

test("카드가 고른 저장소는 이름 모양을 다시 보고 정한다", async () => {
  const store = fakeStorage({ "dojang.github": { token: "t", login: "yeseul", repo: null } });

  const state = await chooseRepoByName("yeseul/algo.solutions");
  assert.equal(state.repo, "yeseul/algo.solutions");
  assert.deepEqual(store.local["dojang.github"].repo, { owner: "yeseul", name: "algo.solutions" });

  for (const bad of ["", "algo", "a/b/c", "../etc/passwd", "yeseul/algo?x=1", "yeseul /algo"])
    await assert.rejects(chooseRepoByName(bad), /이름을 확인/, bad);
});

test("연결하지 않았으면 카드에서 저장소를 고를 수 없다", async () => {
  fakeStorage({});
  await assert.rejects(chooseRepoByName("yeseul/algo"), /먼저 연결/);
});

test("카드의 저장소 목록은 쓸 수 있는 공개 저장소 이름만 보낸다", async () => {
  fakeStorage({ "dojang.github": { token: "t", login: "yeseul", repo: null } });
  const repo = (name, extra = {}) => ({
    owner: { login: "yeseul" },
    name,
    permissions: { push: true },
    archived: false,
    private: false,
    visibility: "public",
    ...extra,
  });
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify([
        repo("algo"),
        repo("diary", { private: true }),
        repo("internal", { visibility: "internal" }),
        repo("old", { archived: true }),
        repo("readonly", { permissions: { push: false } }),
      ]),
      { status: 200 },
    );

  assert.deepEqual(await repoNames(), { repos: ["yeseul/algo"] });
});

test("카드에서 만든 저장소를 바로 올릴 곳으로 정한다", async () => {
  const store = fakeStorage({ "dojang.github": { token: "t", login: "yeseul", repo: null } });
  const sent = [];
  globalThis.fetch = async (url, init = {}) => {
    sent.push({ url: String(url), method: init.method, body: init.body && JSON.parse(init.body) });
    return new Response(
      JSON.stringify({ owner: { login: "yeseul" }, name: "coding-test" }),
      { status: 201 },
    );
  };

  const state = await createAndChooseRepo("  coding-test ");
  assert.equal(state.repo, "yeseul/coding-test");
  assert.deepEqual(store.local["dojang.github"].repo, { owner: "yeseul", name: "coding-test" });
  // 빈 저장소가 되지 않도록 README를 넣어 만듭니다.
  assert.deepEqual(sent, [
    {
      url: "https://api.github.com/user/repos",
      method: "POST",
      body: { name: "coding-test", auto_init: true },
    },
  ]);
  await assert.rejects(createAndChooseRepo("  "), /이름을 적어/);
});

test("이전 버전의 토큰은 확장 세션으로 옮기고 저장소 선택은 그대로 읽는다", async () => {
  const previous = { accessToken: "access", refreshToken: "refresh" };
  const store = fakeStorage({
    "dojang.github": { token: "t", login: "yeseul", repo: REPO },
    "dojang.session": previous,
  }, { legacy: true });
  await protectStorage();
  await protectStorage();
  assert.deepEqual(store.local, { "dojang.github": { login: "yeseul", repo: REPO } });
  assert.deepEqual(store.session, {
    "dojang.github": { token: "t", login: "yeseul" },
    "dojang.session": previous,
  });
});

test("커밋과 도장이 동시에 세션을 읽어도 만료 토큰을 한 번만 갱신한다", async () => {
  fakeStorage({});
  await chrome.storage.session.set({
    "dojang.session": { accessToken: "old", refreshToken: "refresh", expiresAt: 0 },
  });
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return Response.json({ access_token: "new", refresh_token: "new-refresh", expires_in: 3600 });
  };
  const sessions = await Promise.all([getSession(), getSession()]);
  assert.deepEqual(sessions.map(({ accessToken }) => accessToken), ["new", "new"]);
  assert.equal(requests, 1);
});

test("저장소가 이동했거나 공개 설정이 바뀌면 커밋 전에 멈춘다", async () => {
  for (const repository of [{ full_name: "other/algo" }, { visibility: "internal" }]) {
    const calls = fakeGithub({ repository });
    await assert.rejects(commitFiles("t", REPO, FILES, "m"), /저장소/);
    assert.deepEqual(steps(calls), [`GET ${BASE}`]);
  }
});

test("토큰 갱신 중 변경한 저장소에 이전 풀이를 커밋하지 않는다", async () => {
  const store = fakeStorage({ "dojang.github": { token: "old", login: "yeseul", repo: REPO } });
  const calls = fakeGithub({ rejectToken: "old" });
  fakeQuietSignIn();
  const original = globalThis.fetch;
  const another = { owner: "yeseul", name: "another" };
  globalThis.fetch = async (url, options) => {
    if (options?.headers?.Authorization === "Bearer old")
      await chrome.storage.local.set({ "dojang.github": { login: "yeseul", repo: another } });
    return original(url, options);
  };

  const target = { githubLogin: "yeseul", repo: "yeseul/algo" };
  await assert.rejects(uploadSolution({ ...SOLUTION, target }), /저장소가 바뀌었습니다/);
  assert.deepEqual(store.local["dojang.github"].repo, another);
  assert.deepEqual(steps(calls), [`GET ${BASE}`]);
});

test("예상한 복귀 주소와 다르면 인증 코드를 교환하지 않는다", async () => {
  fakeStorage({});
  fakeSignIn({ callback: "https://pkpabpnpecgcpakaehojnphgeajoieih.chromiumapp.org/other?code=auth-code" });
  globalThis.fetch = async () => assert.fail("인증 요청을 보내면 안 됩니다.");
  await assert.rejects(connectGithub(), /복귀 주소/);
});

test("기록할 곳을 바꾸면 앞서 켠 자동 기록이 꺼진다", async () => {
  fakeStorage({});
  await setRecording({ enabled: true });
  const previous = await recordingConsent();
  assert.ok(previous);
  await chooseDestination({ destination: "github" });
  assert.equal(await recordingConsent(), previous);
  await chooseDestination({ destination: "both" });
  assert.equal(await recordingConsent(), null);
  await setRecording({ enabled: true });
  assert.notEqual(await recordingConsent(), previous);
});
