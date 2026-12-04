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
