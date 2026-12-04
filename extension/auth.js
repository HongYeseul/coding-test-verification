import { CONFIG } from "./config.js";

const SESSION_KEY = "dojang.session";

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** PKCE 검증값과 그 해시입니다. supabase-js가 보내는 것과 같은 형식을 씁니다. */
async function createPkce() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(64)));
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
}

async function tokenRequest(grant, body) {
  const response = await fetch(
    `${CONFIG.supabaseUrl}/auth/v1/token?grant_type=${grant}`,
    {
      method: "POST",
      headers: {
        apikey: CONFIG.supabasePublishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  const data = await response.json().catch(() => null);
  // Supabase가 준 영어 원문은 보이지 않습니다. 무엇을 하면 되는지만 말합니다.
  if (!response.ok || !data?.access_token)
    throw new Error("로그인을 마치지 못했습니다. 잠시 후 다시 시도해주세요.");
  return data;
}

async function store(session) {
  const saved = {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    // 만료 30초 전부터 미리 갱신해 등록 도중에 끊기지 않게 합니다.
    expiresAt: Date.now() + (session.expires_in ?? 3600) * 1000 - 30_000,
  };
  await chrome.storage.session.set({ [SESSION_KEY]: saved });
  return saved;
}

/**
 * GitHub 로그인 창을 띄우고 받은 코드를 토큰 응답으로 바꿉니다.
 * scopes를 주면 Supabase가 GitHub에 그 권한을 더 청합니다.
 * interactive가 거짓이면 창을 보이지 않고, 사용자가 무언가 눌러야 하는 순간 실패합니다.
 */
async function authorize(scopes, { interactive = true } = {}) {
  const redirectTo = chrome.identity.getRedirectURL();
  const { verifier, challenge } = await createPkce();
  const url =
    `${CONFIG.supabaseUrl}/auth/v1/authorize?provider=github` +
    `&redirect_to=${encodeURIComponent(redirectTo)}` +
    `&code_challenge=${encodeURIComponent(challenge)}` +
    `&code_challenge_method=s256` +
    (scopes ? `&scopes=${encodeURIComponent(scopes)}` : "");

  // 사용자가 창을 닫으면 크롬이 영어 문장으로 거절합니다. 우리 말로 바꿔 둡니다.
  const callback = await chrome.identity
    .launchWebAuthFlow({ url, interactive })
    .catch(() => {
      throw new Error("GitHub 로그인을 마치지 못했습니다. 창을 닫았다면 다시 눌러주세요.");
    });
  const returned = new URL(callback);
  const redirect = new URL(redirectTo);
  if (returned.origin !== redirect.origin || returned.pathname !== redirect.pathname)
    throw new Error("로그인 복귀 주소를 확인하지 못했습니다.");
  // 오류는 질의값으로도 프래그먼트로도 올 수 있습니다.
  const params = new URLSearchParams(
    returned.search.slice(1) || returned.hash.slice(1),
  );
  if (params.get("error"))
    throw new Error("GitHub에서 로그인을 허용하지 않았습니다. 다시 시도해주세요.");
  const code = params.get("code");
  if (!code) throw new Error("로그인을 마치지 못했습니다. 다시 시도해주세요.");

  return tokenRequest("pkce", {
    auth_code: code,
    code_verifier: verifier,
  });
}

/**
 * GitHub 로그인 창을 띄우고 받은 코드를 세션으로 바꿉니다. 창을 띄우므로 background에서만
 * 부릅니다 — 팝업에서 부르면 창이 닫힐 때 팝업도 닫혀 코드를 세션으로 바꾸지 못합니다.
 */
export async function signIn() {
  return store(await authorize());
}

/**
 * GitHub 권한을 더 받아 로그인합니다. 호출부가 토큰 권한을 확인한 뒤 세션을 저장합니다.
 */
export async function signInWithScopes(scopes) {
  const session = await authorize(scopes);
  if (!session.provider_token) throw new Error("GitHub 권한을 받지 못했습니다.");
  return session;
}

/**
 * 창 없이 GitHub 토큰을 새로 받습니다. 앱을 이미 허락했고 github.com에 로그인돼 있으면
 * GitHub가 묻지 않고 바로 돌려보내 조용히 끝나고, 무언가 눌러야 하면 실패합니다.
 * 세션은 돌려주기만 하고 저장하지 않습니다 — 부르는 쪽이 누구로 로그인됐는지 확인한 뒤
 * keepSession으로 간직합니다. GitHub가 다른 계정으로 돌려보낼 수도 있기 때문입니다.
 */
export async function authorizeQuietly(scopes) {
  return authorize(scopes, { interactive: false });
}

export async function keepSession(session) {
  return store(session);
}

export async function signOut() {
  await chrome.storage.session.remove(SESSION_KEY);
}

/** 저장된 세션을 돌려주고, 만료가 가까우면 먼저 갱신합니다. */
let refreshing = null;
export async function getSession() {
  const stored = (await chrome.storage.session.get(SESSION_KEY))[SESSION_KEY];
  if (!stored?.refreshToken) return null;
  if (stored.expiresAt > Date.now()) return stored;
  if (refreshing?.token === stored.refreshToken) return refreshing.result;
  const active = { token: stored.refreshToken, result: refreshSession(stored.refreshToken) };
  refreshing = active;
  try {
    return await active.result;
  } finally {
    if (refreshing === active) refreshing = null;
  }
}

async function refreshSession(token) {
  const renewed = await tokenRequest("refresh_token", { refresh_token: token }).catch(() => null);
  const storage = chrome.storage.session;
  const current = (await storage.get(SESSION_KEY))[SESSION_KEY];
  if (current?.refreshToken !== token) return current ?? null;
  if (renewed) return store(renewed);
  await storage.remove(SESSION_KEY);
  return null;
}

/** 액세스 토큰의 sub가 곧 사용자 아이디입니다. 서명 검증은 서버와 RLS가 합니다. */
export function userIdFrom(accessToken) {
  const payload = accessToken.split(".")[1];
  if (!payload) return null;
  try {
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json).sub ?? null;
  } catch {
    return null;
  }
}
