import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../extension/content/recording.js", import.meta.url), "utf8");

function problemTab(readSetting, url = "https://leetcode.com/problems/two-sum/submissions/123/") {
  const messages = [];
  const starts = [];
  const target = { destination: "both" };
  const listeners = new Map();
  const location = new URL(url);
  const window = { dispatchEvent: (event) => starts.push(event.detail) };
  runInNewContext(source, {
    window, location,
    crypto: { randomUUID },
    setTimeout: (callback) => queueMicrotask(callback),
    CustomEvent: class {
      constructor(_type, { detail }) { this.detail = detail; }
    },
    document: { addEventListener: (type, listener) => listeners.set(type, listener) },
    chrome: { runtime: {
      onMessage: { addListener() {} },
      async sendMessage({ type }) {
        messages.push(type);
        return type === "capture-enabled" ? readSetting() : { target };
      },
    } },
  });
  return {
    recording: window.dojangRecording, messages, starts, target,
    submit() {
      listeners.get("click")({ isTrusted: true, target: { closest: () => ({ getAttribute: () => "Submit" }) } });
    },
    shortcut(overrides = {}) {
      listeners.get("keydown")?.({ isTrusted: true, key: "Enter", metaKey: true, ...overrides });
    },
  };
}

test("처음 자동 기록 설정을 읽지 못해도 첫 제출과 재제출을 각각 기록한다", async () => {
  let reads = 0;
  const tab = problemTab(() => {
    if (++reads === 1) throw new Error("Receiving end does not exist");
    return { enabled: true };
  });

  assert.equal(await tab.recording.ready, true);
  tab.submit();
  tab.submit();
  assert.equal(tab.starts.length, 2);
  assert.notEqual(tab.starts[0].attemptId, tab.starts[1].attemptId);
  for (const { id, attemptId } of tab.starts)
    assert.equal(await tab.recording.accept(id, attemptId), tab.target);
});

test("자동 기록이 꺼져 있으면 다시 조회하거나 제출을 읽지 않는다", async () => {
  const tab = problemTab(() => ({ enabled: false }));

  assert.equal(await tab.recording.ready, false);
  tab.submit();
  tab.shortcut();
  assert.deepEqual(tab.messages, ["capture-enabled"]);
  assert.deepEqual(tab.starts, []);
});

test("LeetCode에서 Cmd+Enter로 제출해도 정답을 현재 기록 대상에 연결한다", async () => {
  const tab = problemTab(() => ({ enabled: true }));
  await tab.recording.ready;

  tab.shortcut();

  assert.equal(tab.starts.length, 1);
  const { id, attemptId } = tab.starts[0];
  assert.equal(id, "two-sum");
  assert.equal(await tab.recording.accept(id, attemptId), tab.target);
});

test("다른 키 조합, 합성 입력, 대회 화면은 LeetCode 제출로 연결하지 않는다", async () => {
  const tab = problemTab(() => ({ enabled: true }));
  await tab.recording.ready;
  for (const overrides of [
    { isTrusted: false }, { metaKey: false }, { shiftKey: true }, { altKey: true },
    { ctrlKey: true }, { repeat: true }, { isComposing: true }, { key: "a" },
  ]) tab.shortcut(overrides);
  assert.deepEqual(tab.starts, []);

  const contest = problemTab(() => ({ enabled: true }), "https://leetcode.com/contest/example/problems/two-sum/");
  await contest.recording.ready;
  contest.shortcut();
  assert.deepEqual(contest.starts, []);
});
