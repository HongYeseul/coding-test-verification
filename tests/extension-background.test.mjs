import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const source = readFileSync(new URL("../extension/background.js", import.meta.url), "utf8")
  .replace(/^import[\s\S]*?;\n/gm, "");
const flush = () => new Promise((resolve) => setImmediate(resolve));

const ID = "dojang";
const popup = { id: ID, url: "chrome-extension://dojang/popup.html" };
const tab = { id: ID, tab: { id: 1 }, frameId: 0, url: "https://leetcode.com/problems/two-sum/submissions/" };
const problemUrl = "https://leetcode.com/problems/two-sum";
const recordKey = "00000000-0000-4000-8000-000000000000";
const title = "Two Sum";

function worker() {
  let listener;
  const started = [];
  const finishes = [];
  const settings = { consent: "consent", destination: "both", proofUserId: "owner", repo: "user/algo", connected: true };
  const restores = [];
  const context = createContext({
    URL,
    chrome: {
      runtime: {
        id: ID,
        getURL: (path) => `chrome-extension://${ID}/${path}`,
        onInstalled: { addListener: () => {} },
        onMessage: { addListener: (callback) => { listener = callback; } },
      },
      tabs: { onRemoved: { addListener: () => {} } },
    },
    protectStorage: async () => {},
    recordingConsent: async () => settings.consent,
    injectIntoOpenTabs: async () => {},
    uploadSolution: (input) => {
      started.push(input.code);
      return new Promise((resolve, reject) => finishes.push({ resolve, reject }));
    },
    signOut: async () => {},
    chooseRepoByName: async () => {},
    connectGithub: async () => {},
    disconnectGithub: async () => {},
    createAndChooseRepo: async () => {},
    githubState: async () => ({ githubLogin: "user", connected: settings.connected, repo: settings.repo }),
    restoreGithubConnection: async () => {
      restores.push(settings.repo);
      settings.connected = true;
      settings.proofUserId = "owner";
      return true;
    },
    repoNames: async () => ({}),
    proofState: async () => ({ destination: settings.destination, proofUserId: settings.proofUserId }),
    chooseDestination: async ({ destination }) => ({ destination }),
    connectProof: async () => ({ proofUserId: "owner" }),
    submitProof: async ({ expectedUserId }) => ({ expectedUserId, groupCount: 2 }),
    readable: (error) => error.message,
  });
  runInContext(source, context);
  const send = (message, reply = () => {}, sender = tab) => listener(message, sender, reply);
  const request = (message, sender) => new Promise((resolve) => send(message, resolve, sender));
  const target = async () => (await request({ type: "capture-target" })).target;
  return { started, finishes, settings, send, request, target, restores };
}

test("브라우저 재시작 뒤 첫 제출에서 기존 GitHub와 도장 연결을 복구한다", async () => {
  const background = worker();
  background.settings.connected = false;
  background.settings.proofUserId = null;

  const target = await background.target();
  assert.equal(target?.repo, "user/algo");
  assert.equal(target.proofUserId, "owner");
  assert.equal((await background.target()).repo, target.repo);
  assert.deepEqual(background.restores, ["user/algo"]);
});

test("자동 기록이 꺼져 있으면 제출 시 GitHub에 다시 연결하지 않는다", async () => {
  const background = worker();
  background.settings.connected = false;
  background.settings.consent = null;

  assert.equal(await background.target(), null);
  assert.deepEqual(background.restores, []);
});

test("동시에 받은 풀이를 순서대로 올리고 한 건이 실패해도 다음 건을 처리한다", async () => {
  const background = worker();
  const target = await background.target();
  const first = background.request({ type: "push-code", code: "first", target, title, problemUrl });
  const second = background.request({ type: "push-code", code: "second", target, title, problemUrl });
  await flush();
  assert.deepEqual(background.started, ["first"]);
  background.finishes[0].reject(new Error("연결 실패"));
  await flush();
  assert.deepEqual(background.started, ["first", "second"]);
  background.finishes[1].resolve({ repo: "user/algo" });
  assert.equal((await first).error, "연결 실패");
  assert.equal((await second).repo, "user/algo");
});

test("도장 찍기에는 스터디를 고르거나 저장소에 올리는 단계가 없다", async () => {
  const background = worker();
  background.settings.destination = "proof";
  background.settings.repo = null;
  assert.equal(background.send({ type: "submit-code", solutionCode: "x" }), false);
  const state = await background.request({ type: "github-state" }, popup);
  assert.equal(background.send({ type: "choose-proof-group", groupId: "group" }), false);
  assert.equal(state.destination, "proof");
  assert.equal(state.proofUserId, "owner");
  const proof = await background.request({
    type: "submit-proof", target: await background.target(), recordKey, title, problemUrl, code: "solution",
  });
  assert.deepEqual(proof, { expectedUserId: "owner", groupCount: 2 });
  assert.deepEqual(background.started, []);
});

test("동의가 없거나 바뀌면 대기 중인 제출을 올리지 않는다", async () => {
  const background = worker();
  const target = await background.target();
  const first = background.request({ type: "push-code", code: "first", target, title, problemUrl });
  const second = background.request({ type: "push-code", code: "second", target, title, problemUrl });
  await flush();
  background.settings.consent = null;
  assert.equal(await background.target(), null);
  background.settings.consent = "new-consent";
  background.finishes[0].resolve({ repo: "user/algo" });
  await first;
  assert.match((await second).error, /설정이나 계정이 바뀌었습니다/);
  assert.deepEqual(background.started, ["first"]);
});

test("기록 대상을 바꾸면 새 계정이나 저장소에 예전 제출을 보내지 않는다", async () => {
  const background = worker();
  const target = await background.target();
  background.settings.repo = "user/different";
  background.settings.proofUserId = "other";
  const submission = { target, problemUrl, title, code: "solution" };
  assert.match((await background.request({ type: "push-code", ...submission })).error, /바뀌었습니다/);
  assert.match((await background.request({ type: "submit-proof", ...submission, recordKey })).error, /바뀌었습니다/);
  assert.deepEqual(background.started, []);
});

test("지원하는 문제의 최상위 탭에서 온 기록 요청만 처리한다", async () => {
  const background = worker();
  const message = { type: "push-code", target: await background.target(), problemUrl, title, code: "solution" };
  for (const sender of [
    popup,
    { ...tab, id: "another-extension" },
    { ...tab, frameId: 2 },
    { ...tab, url: "https://leetcode.com/contest/weekly-contest-400/problems/two-sum/" },
    { ...tab, url: "https://leetcode.com/problems/another/" },
    { ...tab, url: "https://example.org/problems/two-sum/" },
  ]) {
    assert.equal(background.send(message, () => {}, sender), false);
  }
  assert.equal(background.send({ ...message, code: [] }), false);
  assert.equal(background.send({ type: "set-recording", enabled: true }), false);
  assert.deepEqual(background.started, []);
});
