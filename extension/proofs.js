import { getSession, signIn, userIdFrom } from "./auth.js";
import { CONFIG } from "./config.js";
import { disconnectGithub, getGithub } from "./github.js";

const DESTINATION_KEY = "dojang.destination";
const RECORDING_KEY = "dojang.recording";
const OLD_GROUP_KEY = "dojang.proofGroup";
const DESTINATIONS = ["github", "proof", "both"];

async function destination() {
  const stored = await chrome.storage.local.get([DESTINATION_KEY, OLD_GROUP_KEY]);
  if (DESTINATIONS.includes(stored[DESTINATION_KEY])) return stored[DESTINATION_KEY];
  const previous = stored[OLD_GROUP_KEY];
  const github = previous ? await getGithub() : null;
  return github && previous.login === github.login ? "both" : "github";
}

export async function recordingConsent() {
  return (await chrome.storage.local.get(RECORDING_KEY))[RECORDING_KEY] ?? null;
}

export async function setRecording({ enabled }) {
  if (typeof enabled !== "boolean") throw new Error("자동 기록 설정을 확인해주세요.");
  await chrome.storage.local.set({ [RECORDING_KEY]: enabled ? crypto.randomUUID() : null });
  return { enabled };
}

export async function proofState() {
  const selected = await destination();
  if (selected === "github") return { destination: selected, proofUserId: null };
  const session = await getSession();
  return { destination: selected, proofUserId: session ? userIdFrom(session.accessToken) : null };
}

export async function chooseDestination({ destination: selected }) {
  if (!DESTINATIONS.includes(selected)) throw new Error("정답 제출 시 동작을 선택해주세요.");
  const changed = selected !== await destination();
  await chrome.storage.local.set({
    [DESTINATION_KEY]: selected,
    ...(changed ? { [RECORDING_KEY]: null } : {}),
  });
  await chrome.storage.local.remove(OLD_GROUP_KEY);
  return { destination: selected, changed };
}

export async function connectProof() {
  const previous = await getSession();
  const session = await signIn();
  if (!previous || userIdFrom(previous.accessToken) !== userIdFrom(session.accessToken))
    await disconnectGithub();
  return { proofUserId: userIdFrom(session.accessToken) };
}

export async function submitProof({ expectedUserId, recordKey, title, problemUrl, code }) {
  if ((await destination()) === "github")
    throw new Error("팝업에서 도장 찍기를 선택해주세요.");
  const session = await getSession();
  if (!session)
    throw Object.assign(new Error("로그인이 필요합니다."), { reconnect: true });
  if (!expectedUserId || expectedUserId !== userIdFrom(session.accessToken))
    throw new Error("로그인 계정이 바뀌었습니다. 기록을 남길 계정으로 로그인해주세요.");

  const response = await fetch(`${CONFIG.siteUrl}/api/proofs`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ destination: "profile", recordKey, title, problemUrl, solutionCode: code }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw Object.assign(new Error(result?.error ?? "도장을 찍지 못했습니다."), {
      reconnect: response.status === 401,
    });
  if (!Number.isInteger(result?.groupCount)) throw new Error("도장 결과를 확인하지 못했습니다. 다시 시도해주세요.");
  return { groupCount: result.groupCount, pendingCount: result.pendingCount, url: `${CONFIG.siteUrl}/settings/profile#activity` };
}
