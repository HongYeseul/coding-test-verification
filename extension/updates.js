import { CONFIG } from "./config.js";

export const RELEASES_URL = `${CONFIG.appUrl}/releases`;

const LATEST_RELEASE_URL = `https://api.github.com/repos${new URL(CONFIG.appUrl).pathname}/releases/latest`;
const CACHE_KEY = "dojang.latestRelease";
const CACHE_TTL = 60 * 60_000;

async function latestVersion() {
  const cached = (await chrome.storage.local.get(CACHE_KEY))[CACHE_KEY];
  const now = Date.now();
  if (cached?.checkedAt <= now && cached.checkedAt > now - CACHE_TTL)
    return cached.version;

  const response = await fetch(LATEST_RELEASE_URL, {
    credentials: "omit",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return null;

  const release = await response.json();
  const version = release?.tag_name?.match(/^extension-v(\d+(?:\.\d+){2,3})$/)?.[1];
  // 태그만 만들었거나 ZIP을 올리기 전인 릴리스는 업데이트로 표시하지 않습니다.
  const hasZip = version && release.assets?.some(
    ({ name, state }) => name === `dojang-extension-v${version}.zip` && state === "uploaded",
  );
  const latest = hasZip && !release.draft && !release.prerelease ? version : null;
  await chrome.storage.local.set({ [CACHE_KEY]: { version: latest, checkedAt: now } });
  return latest;
}

export async function availableUpdate(installed) {
  try {
    // 스토어에서 설치한 확장은 Chrome이 업데이트합니다.
    const { installType } = await chrome.management.getSelf();
    if (installType !== "development") return null;

    const latest = await latestVersion();
    if (!latest) return null;

    const installedParts = installed.split(".").map(Number);
    for (const [index, part] of latest.split(".").entries()) {
      const difference = Number(part) - (installedParts[index] ?? 0);
      if (difference < 0) return null;
      if (difference > 0)
        return { version: latest, url: `${RELEASES_URL}/tag/extension-v${latest}` };
    }
  } catch {
    // 버전 확인이 실패해도 팝업의 로그인과 저장소 설정은 사용할 수 있습니다.
  }
  return null;
}
