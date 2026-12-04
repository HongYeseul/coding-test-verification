import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext } from "node:vm";

const source = readFileSync(new URL("../extension/content/baekjoon.js", import.meta.url), "utf8");

function submitPage({ enabled = true } = {}) {
  const listeners = new Map();
  const timers = [];
  const messages = [];
  let now = 1000;
  const form = {
    action: "https://acmicpc.net/submit/1000",
    method: "post",
    addEventListener: (name, listener) => listeners.set(name, listener),
    querySelector: () => ({ textContent: "C++17" }),
  };
  runInContext(source, createContext({
    window: { dojangRecording: {
      enabled: () => enabled,
      request: (message) => messages.push(message),
    } },
    location: { origin: "https://acmicpc.net", pathname: "/submit/1000", search: "" },
    document: {
      getElementById: () => form,
      querySelector: () => ({ getAttribute: () => "/user/fixture" }),
    },
    URLSearchParams,
    sessionStorage: { removeItem: () => {} },
    Date: { now: () => now },
    crypto: { randomUUID: () => "fixture-key" },
    setTimeout: (callback, delay) => timers.push({ callback, dueAt: now + delay }),
  }));
  return {
    click: (isTrusted = true) => listeners.get("click")({
      isTrusted,
      target: { closest: () => true },
    }),
    advance: (elapsed) => {
      now += elapsed;
      for (const { callback, dueAt } of timers) if (dueAt <= now) callback();
    },
    serialize: (code) => listeners.get("formdata")({
      formData: { get: (field) => {
        assert.equal(field, "source");
        return code;
      } },
    }),
    pending: () => messages.findLast((message) => message.type === "boj-submit") ?? null,
  };
}

test("사용자 클릭 뒤 보안 확인이 끝나면 실제 전송할 코드만 한 번 저장한다", () => {
  const page = submitPage();
  page.click();
  page.advance(1500);
  page.serialize("final code");
  assert.equal(page.pending()?.code, "final code");
  assert.equal(page.pending()?.sentAt, 2500);
  page.serialize("unrelated code");
  assert.equal(page.pending()?.code, "final code");
});

test("직접 누르지 않았거나 지난 클릭으로는 제출을 감지하지 않는다", () => {
  const page = submitPage();
  page.click(false);
  page.serialize("scripted code");
  assert.equal(page.pending(), null);
  page.click();
  page.advance(121_000);
  page.serialize("stale code");
  assert.equal(page.pending(), null);
});

test("자동 기록을 켜기 전에는 제출 코드를 읽지 않는다", () => {
  const page = submitPage({ enabled: false });
  page.click();
  page.serialize("code");
  assert.equal(page.pending(), null);
});

async function resultPage(label, accepted = true) {
  const cards = [];
  const pending = {
    id: "1000", user: "/user/fixture", code: "print(1)", language: "Python 3",
    sentAt: 1000, recordKey: "fixture-key", solutionId: "solution-105354571",
  };
  let pendingSubmission = pending;
  const result = {
    textContent: label,
    classList: { contains: (name) => name === "result-ac" && accepted },
  };
  const row = { querySelector: (selector) => selector === ".result-text" ? result : null };
  const table = {};
  let notify;
  runInContext(source, createContext({
    window: {
      dojangConnected: () => true,
      dojangCard: (card) => cards.push(card),
      dojangRecording: {
        enabled: () => true,
        ready: Promise.resolve(true),
        request: async ({ type, recordKey }) => {
          if (type === "boj-pending") return { pending: pendingSubmission };
          if (type === "boj-finish" && recordKey === pendingSubmission?.recordKey)
            pendingSubmission = null;
          return {};
        },
      },
    },
    location: { origin: "https://acmicpc.net", pathname: "/status", search: "?from_mine=1&problem_id=1000&user_id=fixture" },
    document: {
      querySelector: () => ({ getAttribute: () => pending.user }),
      getElementById: (id) => id === "status-table" ? table : id === pending.solutionId ? row : null,
    },
    sessionStorage: { removeItem: () => {} },
    MutationObserver: class {
      constructor(callback) { notify = callback; }
      observe() {}
      disconnect() {}
    },
    URLSearchParams,
    TextEncoder,
    Date: { now: () => 2000 },
    setTimeout: () => 1,
    clearTimeout: () => {},
  }));
  await new Promise((resolve) => setImmediate(resolve));
  return {
    cards,
    pending: () => pendingSubmission !== null,
    update: (label, isAccepted) => {
      result.textContent = label;
      accepted = isAccepted;
      notify();
    },
  };
}

test("서브태스크 100점과 기존 정답 결과는 도장 찍기로 이어진다", async () => {
  for (const label of ["100점", "100 점", "맞았습니다!!", "Accepted", "맞았습니다!! (10/10)"]) {
    const page = await resultPage(label);
    assert.equal(page.cards.length, 1, label);
    assert.equal(page.cards[0].grading.accepted, true);
    assert.equal(page.cards[0].recordKey, "fixture-key");
    assert.equal(page.pending(), false);
  }
});

test("부분 점수와 채점 중 표시는 정답으로 처리하지 않는다", async () => {
  for (const label of ["80점", "99점", "1000점", "100%", "채점 중 (100%)", "맞았습니다!! (9/10)"]) {
    const page = await resultPage(label);
    assert.equal(page.cards.length, 0, label);
    assert.equal(page.pending(), true);
  }
  assert.equal((await resultPage("100점", false)).cards.length, 0);
});

test("채점 중에서 서브태스크 100점으로 바뀌면 한 번만 감지한다", async () => {
  const page = await resultPage("채점 중 (100%)", false);
  assert.equal(page.cards.length, 0);
  page.update("100점", true);
  assert.equal(page.cards.length, 1);
  page.update("100점", true);
  assert.equal(page.cards.length, 1);
});
