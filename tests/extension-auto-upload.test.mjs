import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const source = readFileSync(new URL("../extension/content/card.js", import.meta.url), "utf8");
const solution = { title: "지어낸 문제", problemUrl: "https://leetcode.com/problems/example", code: "print(1)", language: "python3", statement: { tag: "div", kids: ["본문"] } };
const githubResult = { repo: "user/algo", url: "https://github.com/user/algo" };
const stampResult = { groupCount: 2, pendingCount: 1, url: "https://coding-test-verification.vercel.app/settings/profile#activity" };
const both = { ...githubResult, connected: true, destination: "both", proofUserId: "owner" };

class Node {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.dataset = {};
    this.listeners = {};
    this.className = "";
    this.classList = {
      contains: (name) => this.className.split(" ").includes(name),
      add: (name) => { if (!this.classList.contains(name)) this.className += ` ${name}`; },
      remove: (name) => { this.className = this.className.split(" ").filter((item) => item !== name).join(" "); },
      toggle: (name, yes) => yes ? this.classList.add(name) : this.classList.remove(name),
    };
  }
  get lastChild() { return this.children.at(-1); }
  append(...nodes) { for (const node of nodes) { node.remove(); node.parentElement = this; this.children.push(node); } }
  replaceChildren(...nodes) { for (const node of [...this.children]) node.remove(); this.append(...nodes); }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((node) => node !== this); this.parentElement = null; }
  replaceWith(node) { const parent = this.parentElement; const index = parent.children.indexOf(this); this.remove(); node.remove(); parent.children.splice(index, 0, node); node.parentElement = parent; }
  setAttribute() {}
  focus() {}
  addEventListener(name, callback) { this.listeners[name] = callback; }
  querySelector(selector) { return this.walk().find((node) => selector.startsWith(".dojang-card[") ? node.classList.contains("dojang-card") : node.classList.contains(selector.slice(1))) ?? null; }
  walk() { return this.children.flatMap((node) => [node, ...node.walk()]); }
}

function page(handler = () => ({ repo: "user/algo", url: "https://github.com/user/algo" }), target = { ...githubResult, destination: "github", githubLogin: "user" }) {
  const calls = [];
  const body = new Node("body");
  const window = {
    dojangSeal: () => new Node("svg"),
    matchMedia: () => ({ matches: false }),
  };
  const context = createContext({
    window,
    document: { body, createElement: (tag) => new Node(tag), querySelector: (selector) => body.querySelector(selector) },
    chrome: { runtime: { id: "extension", sendMessage: async (message) => {
      calls.push(message);
      return handler(message);
    } } },
    crypto: { randomUUID: () => "world" },
    clearTimeout: () => {},
  });
  runInContext(source, context);
  return { calls, body, window, card: (input = solution) => window.dojangCard({ target, ...input }) };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("클릭 없이 GitHub에만 보내고 성공 후 완료를 표시한다", async () => {
  let done = 0;
  const tab = page();
  tab.card({ ...solution, onStamped: () => { done += 1; } });
  await flush();
  assert.deepEqual(tab.calls.map((message) => message.type), ["push-code"]);
  assert.deepEqual(JSON.parse(JSON.stringify(tab.calls[0].statement)), solution.statement);
  assert.equal(done, 1);
  assert.equal(tab.body.querySelector(".dojang-heading").textContent, "저장소에 올렸습니다");
});

test("카드를 닫고 같은 정답을 다시 감지해도 진행 중인 업로드를 중복하지 않는다", async () => {
  let finish;
  const tab = page(() => new Promise((resolve) => { finish = resolve; }));
  tab.card();
  await flush();
  tab.window.dojangCardRemove();
  tab.card();
  await flush();
  assert.equal(tab.calls.filter((message) => message.type === "push-code").length, 1);
  finish({ repo: "user/algo", url: "https://github.com/user/algo" });
  await flush();
});

test("실패하면 완료 처리하지 않고 다시 올리기로 재시도한다", async () => {
  let attempts = 0;
  let done = 0;
  const tab = page(() => ++attempts === 1 ? { error: "연결 실패" } : { repo: "user/algo", url: "https://github.com/user/algo" });
  tab.card({ ...solution, onStamped: () => { done += 1; } });
  await flush();
  assert.equal(done, 0);
  const retry = tab.body.walk().find((node) => node.textContent === "다시 올리기");
  assert.ok(retry);
  retry.listeners.click({ isTrusted: true });
  await flush();
  assert.equal(done, 1);
  assert.equal(attempts, 2);
});

test("제출 때 기록할 대상이 정해지지 않았으면 요청과 결과 카드를 만들지 않는다", async () => {
  const tab = page(undefined, null);
  tab.card();
  await flush();
  assert.deepEqual(tab.calls, []);
  assert.equal(tab.body.querySelector(".dojang-heading"), null);
});

test("서로 다른 정답이 연달아 오면 두 풀이 모두 올린다", async () => {
  const finishes = [];
  const tab = page(() => new Promise((resolve) => finishes.push(resolve)));
  tab.card();
  await flush();
  tab.card({ ...solution, problemUrl: "https://leetcode.com/problems/next-example" });
  await flush();
  assert.equal(tab.calls.filter((message) => message.type === "push-code").length, 2);
  for (const finish of finishes) finish({ repo: "user/algo", url: "https://github.com/user/algo" });
  await flush();
});

test("커밋과 도장을 함께 시작하고 둘 다 성공하면 완료를 표시한다", async () => {
  for (const [first, second] of [["push-code", "submit-proof"], ["submit-proof", "push-code"]]) {
    const finish = new Map();
    const tab = page(({ type }) => new Promise((resolve) => finish.set(type, resolve)), both);
    const results = { "push-code": githubResult, "submit-proof": stampResult };
    let completed = 0;
    tab.card({ ...solution, onStamped: () => { completed += 1; } });
    await flush();
    assert.ok(finish.has(first) && finish.has(second));
    assert.ok(tab.body.walk().some((node) => node.textContent === "올리는 중…"));
    assert.ok(tab.body.walk().some((node) => node.textContent === "찍는 중…"));

    finish.get(first)(results[first]);
    await flush();
    assert.equal(completed, 0);
    assert.equal(tab.body.querySelector(".dojang-timer"), null);
    assert.ok(tab.body.walk().some((node) => node.href === results[first].url));

    finish.get(second)(results[second]);
    await flush();
    assert.equal(completed, 1);
    assert.equal(tab.body.querySelector(".dojang-heading").textContent, "저장소에 올리고 도장을 찍었습니다");
    assert.ok(tab.body.querySelector(".dojang-timer"));
  }
});

test("도장만 실패하면 같은 기록 키로 도장만 다시 찍는다", async () => {
  let stampCount = 0;
  const tab = page((message) => {
    if (message.type === "push-code") return githubResult;
    if (++stampCount === 1) return { error: "응답 유실" };
    return stampResult;
  }, both);
  let completed = 0;
  tab.card({ ...solution, recordKey: "record", onStamped: () => { completed += 1; } });
  await flush();
  assert.equal(completed, 0);
  const retry = tab.body.walk().find((node) => node.textContent === "도장 다시 찍기");
  assert.ok(retry);
  await retry.listeners.click({ isTrusted: true });
  await flush();
  const stamps = tab.calls.filter(({ type }) => type === "submit-proof");
  assert.equal(tab.calls.filter(({ type }) => type === "push-code").length, 1);
  assert.equal(stamps.length, 2);
  assert.equal(stamps[0].groupId, undefined);
  assert.equal(stamps[0].target.proofUserId, "owner");
  assert.equal(stamps[0].recordKey, "record");
  assert.equal(stamps[0].code, solution.code);
  assert.equal(stamps[0].statement, undefined);
  assert.deepEqual(stamps[0], stamps[1]);
  assert.equal(completed, 1);
  assert.equal(tab.body.querySelector(".dojang-heading").textContent, "저장소에 올리고 도장을 찍었습니다");
  assert.ok(tab.body.walk().some((node) => node.textContent === "스터디 2곳에 반영 · 검수 대기 1곳"));
});

test("커밋만 실패하면 완료된 도장을 남기고 커밋만 다시 올린다", async () => {
  let pushes = 0;
  let completed = 0;
  const tab = page(({ type }) => {
    if (type === "submit-proof") return stampResult;
    return ++pushes === 1 ? { error: "연결 실패" } : githubResult;
  }, both);
  tab.card({ ...solution, onStamped: () => { completed += 1; } });
  await flush();
  assert.equal(completed, 0);
  assert.equal(tab.body.querySelector(".dojang-timer"), null);
  assert.ok(tab.body.walk().some((node) => node.href === stampResult.url));
  const retry = tab.body.walk().find((node) => node.textContent === "다시 올리기");
  assert.ok(retry);
  await retry.listeners.click({ isTrusted: true });
  await flush();
  assert.equal(pushes, 2);
  assert.equal(tab.calls.filter(({ type }) => type === "submit-proof").length, 1);
  assert.equal(completed, 1);
});

test("GitHub 계정이 바뀌면 이전 제출을 다시 올리지 않는다", async () => {
  let pushes = 0;
  const tab = page(({ type }) => {
    if (type === "submit-proof") return stampResult;
    if (type === "connect-github") return { login: "other", repo: null };
    pushes += 1;
    return { error: "GitHub 연결 만료", reconnect: true };
  }, both);
  tab.card();
  await flush();
  const reconnect = tab.body.walk().find((node) => node.textContent === "GitHub 다시 연결");
  await reconnect.listeners.click({ isTrusted: false });
  assert.equal(tab.calls.filter(({ type }) => type === "connect-github").length, 0);
  await reconnect.listeners.click({ isTrusted: true });
  await flush();
  assert.equal(pushes, 1);
  assert.equal(tab.calls.filter(({ type }) => type === "submit-proof").length, 1);
  assert.ok(tab.body.walk().some((node) => node.textContent?.includes("다시 제출해주세요")));
});

test("도장만 찍으면 저장소 없이 내 활동에 자동으로 기록한다", async () => {
  const tab = page(() => ({ groupCount: 0, pendingCount: 0, url: "https://example.com/settings/profile#activity" }),
    { connected: false, repo: null, destination: "proof", proofUserId: "owner" });
  tab.card({ ...solution, recordKey: "record" });
  await flush();
  assert.deepEqual(tab.calls.map(({ type }) => type), ["submit-proof"]);
  assert.equal(tab.calls[0].target.proofUserId, "owner");
  assert.equal(tab.calls[0].groupId, undefined);
  assert.ok(tab.body.walk().some((node) => node.textContent === "내 활동에 기록"));
  assert.equal(tab.body.querySelector(".dojang-heading").textContent, "도장을 찍었습니다");
});
