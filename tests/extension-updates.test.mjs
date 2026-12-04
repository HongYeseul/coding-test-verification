import assert from "node:assert/strict";
import test from "node:test";
import { availableUpdate, RELEASES_URL } from "../extension/updates.js";

const CACHE_KEY = "dojang.latestRelease";
const release = {
  tag_name: "extension-v0.3.10",
  assets: [{ name: "dojang-extension-v0.3.10.zip", state: "uploaded" }],
};

function fakeReleaseApi(t, payload, { ok = true, installType = "development" } = {}) {
  const requests = [];
  const stored = {};
  const originalChrome = globalThis.chrome;
  const originalFetch = globalThis.fetch;
  globalThis.chrome = {
    management: { getSelf: async () => ({ installType }) },
    storage: {
      local: {
        get: async (key) => ({ [key]: stored[key] }),
        set: async (items) => Object.assign(stored, items),
      },
    },
  };
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return { ok, json: async () => payload };
  };
  t.after(() => {
    globalThis.chrome = originalChrome;
    globalThis.fetch = originalFetch;
  });
  return { requests, stored };
}

test("공개 ZIP 버전을 숫자로 비교하며 조회 결과를 한 시간 캐시한다", async (t) => {
  const { requests, stored } = fakeReleaseApi(t, release);
  assert.deepEqual(await availableUpdate("0.3.2"), {
    version: "0.3.10",
    url: `${RELEASES_URL}/tag/extension-v0.3.10`,
  });
  assert.equal(await availableUpdate("0.3.10"), null);
  assert.equal(await availableUpdate("0.4.0"), null);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.credentials, "omit");

  stored[CACHE_KEY].checkedAt -= 60 * 60_000;
  await availableUpdate("0.3.2");
  assert.equal(requests.length, 2);
});

test("스토어 설치본에서는 GitHub ZIP 업데이트를 조회하지 않는다", async (t) => {
  const { requests } = fakeReleaseApi(t, release, { installType: "normal" });
  assert.equal(await availableUpdate("0.3.2"), null);
  assert.equal(requests.length, 0);
});

test("ZIP이 아직 게시되지 않았거나 사전 릴리스면 업데이트를 표시하지 않는다", async (t) => {
  await t.test("ZIP 업로드 전", async (t) => {
    fakeReleaseApi(t, { ...release, assets: [{ ...release.assets[0], state: "new" }] });
    assert.equal(await availableUpdate("0.3.2"), null);
  });
  await t.test("사전 릴리스", async (t) => {
    fakeReleaseApi(t, { ...release, prerelease: true });
    assert.equal(await availableUpdate("0.3.2"), null);
  });
});

test("GitHub 조회에 실패하면 업데이트를 표시하지 않는다", async (t) => {
  fakeReleaseApi(t, null, { ok: false });
  assert.equal(await availableUpdate("0.3.2"), null);
});
