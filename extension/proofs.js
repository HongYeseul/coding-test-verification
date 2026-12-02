import { getSession, userIdFrom } from "./auth.js";
import { CONFIG } from "./config.js";
import { getGithub } from "./github.js";

const PROOF_GROUP_KEY = "dojang.proofGroup";

async function proofSelection() {
  const [stored, github] = await Promise.all([
    chrome.storage.local.get(PROOF_GROUP_KEY),
    getGithub(),
  ]);
  const selection = stored[PROOF_GROUP_KEY];
  return selection && selection.login === github?.login ? selection : null;
}

export async function proofGroup() {
  return (await proofSelection())?.groupId ?? null;
}

export async function clearProofGroup() {
  await chrome.storage.local.remove(PROOF_GROUP_KEY);
}

async function requireSession() {
  const session = await getSession();
  if (session) return session;
  throw Object.assign(new Error("로그인이 만료됐습니다. 다시 로그인해주세요."), { reconnect: true });
}

async function loadGroups(session) {
  const response = await fetch(
    `${CONFIG.supabaseUrl}/rest/v1/groups?select=id,name&is_coding_study=is.true&record_kind=neq.DURATION&order=name`,
    {
      headers: {
        apikey: CONFIG.supabasePublishableKey,
        Authorization: `Bearer ${session.accessToken}`,
      },
    },
  );
  if (!response.ok)
    throw Object.assign(new Error("스터디 목록을 불러오지 못했습니다. 다시 시도해주세요."), {
      reconnect: response.status === 401,
    });
  return response.json();
}

export async function proofGroups() {
  return { groups: await loadGroups(await requireSession()) };
}

export async function chooseProofGroup({ groupId }) {
  if (!groupId) {
    await clearProofGroup();
    return { proofGroupId: null };
  }
  const github = await getGithub();
  if (!github?.login) throw new Error("GitHub로 먼저 로그인해주세요.");
  const session = await requireSession();
  const userId = userIdFrom(session.accessToken);
  if (!userId) throw new Error("로그인 정보를 읽지 못했습니다. 다시 로그인해주세요.");
  const groups = await loadGroups(session);
  if (!groups.some((group) => group.id === groupId))
    throw new Error("도장을 찍을 코딩 테스트 스터디를 다시 골라주세요.");
  await chrome.storage.local.set({ [PROOF_GROUP_KEY]: { login: github.login, userId, groupId } });
  return { proofGroupId: groupId };
}

export async function submitProof({ groupId, recordKey, title, problemUrl, code }) {
  const selection = await proofSelection();
  if (!selection || selection.groupId !== groupId)
    throw new Error("도장을 찍을 스터디 설정이 바뀌었습니다.");
  const session = await requireSession();
  if (selection.userId !== userIdFrom(session.accessToken))
    throw new Error("로그인 계정이 바뀌었습니다. 도장을 찍을 스터디를 다시 골라주세요.");

  const response = await fetch(`${CONFIG.siteUrl}/api/proofs`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ groupId, recordKey, title, problemUrl, solutionCode: code }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw Object.assign(new Error(result?.error ?? "도장을 찍지 못했습니다."), {
      reconnect: response.status === 401,
    });
  return { autoApproved: Boolean(result?.autoApproved), url: CONFIG.siteUrl };
}
