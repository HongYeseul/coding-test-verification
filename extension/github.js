import { authorizeQuietly, keepSession, signInWithScopes } from "./auth.js";
import { solutionFiles } from "./solution-files.js";

const GITHUB_KEY = "dojang.github";
const API = "https://api.github.com";

/**
 * 저장소에 쓰는 권한입니다. OAuth 앱 권한은 저장소 하나로 좁힐 수 없어 공개 저장소 쓰기만
 * 받습니다. 비공개 저장소까지 쓰려면 repo를 받아야 하는데, 그건 모든 비공개 저장소를 여는
 * 권한입니다.
 */
export const REPO_SCOPE = "public_repo";

/** GitHub API가 거절한 요청입니다. 상태 코드로 무엇을 안내할지 가립니다. */
export class GithubError extends Error {
  constructor(status, message) {
    super(message || `GitHub 요청이 실패했습니다 (${status}).`);
    this.status = status;
  }
}

/**
 * api.github.com은 어느 오리진에나 CORS를 열어 두어 사이트 권한 없이 부를 수 있습니다.
 * 쿠키는 보내지 않고 토큰만 씁니다.
 */
async function send(token, path, { method = "GET", body } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    redirect: "error",
    // GitHub는 읽기 응답에 `Cache-Control: private, max-age=60`을 붙입니다. 그대로 두면 브라우저가
    // 60초 동안 GitHub에 묻지 않고 옛 응답을 돌려줍니다. 한 문제를 올리고 1분 안에 다음 문제를
    // 올리면 방금 옮긴 브랜치 끝 대신 그 전 끝을 읽었고, 그 위에 지은 커밋은 브랜치를 옮기지
    // 못했습니다(422). 다시 읽어도 같은 옛 값이라 두 번째도 실패했습니다. 매번 GitHub에 되묻고,
    // 바뀌지 않았으면 304로 가볍게 받습니다.
    cache: "no-cache",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new GithubError(response.status, data?.message);
  return { data, response };
}

async function api(token, path, options) {
  return (await send(token, path, options)).data;
}

/** 화면에 적는 저장소 이름입니다. */
export function repoName(repo) {
  return `${repo.owner}/${repo.name}`;
}

/** 저장소의 GitHub 주소입니다. 카드와 팝업의 저장소 이름이 여기로 갑니다. */
export function repoUrl(repo) {
  return `https://github.com/${encodePath(repoName(repo))}`;
}

function repoPath(repo) {
  return `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`;
}

/** 경로의 마디마다 따로 인코딩합니다. 폴더 이름에 한글과 공백이 들어갑니다. */
function encodePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function toBase64(text) {
  let binary = "";
  for (const byte of new TextEncoder().encode(text))
    binary += String.fromCharCode(byte);
  return btoa(binary);
}

function toRepo(data) {
  return { owner: data.owner.login, name: data.name };
}

/** 연결 상태입니다. `{ token, login, repo }`이고, 토큰이 거절되면 token만 비웁니다. */
export async function getGithub() {
  const selection = (await chrome.storage.local.get(GITHUB_KEY))[GITHUB_KEY];
  if (!selection) return null;
  const credentials = (await chrome.storage.session.get(GITHUB_KEY))[GITHUB_KEY];
  return { ...selection, token: credentials && credentials.login === selection.login ? credentials.token : null };
}

async function saveGithub({ token, ...selection }) {
  await saveGithubToken(selection.login, token);
  await chrome.storage.local.set({ [GITHUB_KEY]: selection });
}

function saveGithubToken(login, token) {
  return chrome.storage.session.set({ [GITHUB_KEY]: { login, token } });
}

async function forgetRejectedToken(github) {
  const storage = chrome.storage.session;
  const credentials = (await storage.get(GITHUB_KEY))[GITHUB_KEY];
  if (credentials?.login === github.login && credentials.token === github.token)
    await storage.remove(GITHUB_KEY);
}

/**
 * 확장이 가진 토큰과 고른 저장소를 버립니다. 토큰을 GitHub에서 폐기하려면 client secret이
 * 있어야 해서 여기서는 못 합니다. 권한까지 거두려면 GitHub 설정에서 지웁니다.
 */
export async function disconnectGithub() {
  await chrome.storage.session.remove(GITHUB_KEY);
  await chrome.storage.local.remove(GITHUB_KEY);
}

/**
 * 저장소에 쓸 권한을 받아 연결합니다. 로그인 창을 띄우므로 background에서만 부릅니다 —
 * 팝업은 포커스를 잃으면 닫혀, 창이 돌아오기 전에 받을 곳이 사라집니다.
 *
 * 같은 계정으로 다시 연결하면 전에 고른 저장소를 그대로 둡니다. 다시 연결하는 것은
 * 대개 토큰이 거절됐을 때라, 저장소까지 다시 고르게 하지 않으려는 것입니다.
 */
export async function connectGithub() {
  const session = await signInWithScopes(REPO_SCOPE);
  const token = session.provider_token;
  let user;
  let response;
  try {
    ({ data: user, response } = await send(token, "/user"));
  } catch (error) {
    throw new Error(explain(error));
  }
  // 권한이 빠진 토큰이면 올릴 때마다 실패하므로 여기서 멈춥니다.
  const scopes = response.headers.get("X-OAuth-Scopes");
  if (
    scopes !== null &&
    !scopes
      .split(",")
      .map((scope) => scope.trim())
      .some((scope) => scope === "public_repo" || scope === "repo")
  )
    throw new Error("저장소에 쓸 권한을 받지 못했습니다. 다시 연결해주세요.");
  const previous = await getGithub();
  const repo = previous?.login === user.login ? previous.repo : null;
  await saveGithub({ token, login: user.login, repo });
  await keepSession(session);
  return { login: user.login, repo: repo ? repoName(repo) : null };
}

/** 풀이를 올릴 수 있는 공개 저장소를 최근에 푸시한 순으로 100개까지 가져옵니다. */
export async function listRepos() {
  return withToken(async (token) => {
    const repos = await api(token, "/user/repos?per_page=100&sort=pushed");
    return repos
      .filter((repo) => repo.permissions?.push && isPublicRepo(repo))
      .map(toRepo);
  });
}

/** 공개 저장소를 새로 만듭니다. README를 넣어 만들어 처음부터 브랜치가 있게 합니다. */
export async function createRepo(name) {
  return withToken(async (token) => {
    try {
      return toRepo(
        await api(token, "/user/repos", {
          method: "POST",
          body: { name, auto_init: true },
        }),
      );
    } catch (error) {
      if (error instanceof GithubError && error.status === 422)
        throw new Error("같은 이름의 저장소가 있거나 쓸 수 없는 이름입니다.");
      throw error;
    }
  });
}

export async function chooseRepo(repo) {
  const github = await getGithub();
  if (!github) return;
  await chrome.storage.local.set({
    [GITHUB_KEY]: { login: github.login, repo: { owner: repo.owner, name: repo.name } },
  });
}

/**
 * 올릴 곳이 정해져 있으면 그 이름을, 아니면 null을 돌려줍니다. 카드가 올릴지 정합니다.
 * 토큰이 비어 있어도 고른 저장소가 있으면 올려 봅니다. 올리는 쪽이 창 없이 토큰을 다시
 * 받아 보고, 안 되면 카드가 ‘GitHub 다시 연결’을 띄웁니다.
 */
export async function uploadTarget() {
  const github = await getGithub();
  return github?.repo ? repoName(github.repo) : null;
}

/**
 * 카드가 저장소 줄을 그리는 데 쓰는 상태입니다. 토큰은 카드로 내보내지 않습니다.
 * 토큰이 거절돼 비었어도 고른 저장소는 남아 있어 ‘다시 연결’로 이어 씁니다.
 */
export async function githubState() {
  const github = await getGithub();
  return {
    connected: Boolean(github?.token),
    githubLogin: github?.login ?? null,
    repo: github?.repo ? repoName(github.repo) : null,
    url: github?.repo ? repoUrl(github.repo) : null,
  };
}

/** 카드의 저장소 목록입니다. 이름만 보냅니다. */
export async function repoNames() {
  return { repos: (await listRepos()).map(repoName) };
}

/**
 * 카드에서 고른 저장소를 정합니다. 목록에서 고른 이름이라도 모양을 다시 봅니다 —
 * 메시지는 콘텐츠 스크립트가 보내고, 그 스크립트는 남의 페이지에 붙어 있습니다.
 */
export async function chooseRepoByName(fullName) {
  const match = /^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/.exec(
    String(fullName ?? ""),
  );
  if (!match) throw new Error("저장소 이름을 확인해주세요.");
  if (!(await getGithub())?.token)
    throw new Error("GitHub 저장소를 먼저 연결해주세요.");
  await chooseRepo({ owner: match[1], name: match[2] });
  return githubState();
}

/** 카드에서 새 저장소를 만들고 바로 올릴 곳으로 정합니다. */
export async function createAndChooseRepo(name) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) throw new Error("새 저장소 이름을 적어주세요.");
  await chooseRepo(await createRepo(trimmed));
  return githubState();
}

/**
 * 정답 풀이를 고른 저장소에 올리고 문제 폴더의 주소를 돌려줍니다.
 */
export async function uploadSolution(input) {
  const solution = solutionFiles(input);
  if (!solution)
    throw new Error("이 문제는 저장소에 둘 자리를 정하지 못했습니다.");
  return withToken(async (token, github) => {
    if (!github.repo) throw new Error("올릴 저장소를 먼저 골라주세요.");
    if (input.target && (
      input.target.githubLogin !== github.login || input.target.repo !== repoName(github.repo)
    )) throw new Error("GitHub 계정이나 저장소가 바뀌었습니다.");
    const { branch, unchanged } = await commitFiles(
      token,
      github.repo,
      solution.files,
      solution.message,
    );
    return {
      repo: repoName(github.repo),
      url: `https://github.com/${encodePath(repoName(github.repo))}/tree/${encodePath(branch)}/${encodePath(solution.folder)}`,
      unchanged: Boolean(unchanged),
    };
  });
}

/**
 * 파일 여러 개를 커밋 하나로 올립니다. 원격 브랜치를 바로 옮기므로 따로 push할 것이 없습니다.
 *
 * 내용 API는 파일 하나에 커밋 하나라, 코드와 README를 함께 올리려고 Git 데이터 API로
 * 트리를 짓습니다. 트리가 그대로면(같은 코드로 다시 찍은 경우) 커밋하지 않습니다.
 */
export async function commitFiles(token, repo, files, message) {
  const base = repoPath(repo);
  const info = await api(token, base);
  // 목록에서 고른 뒤 권한이 바뀌었을 수 있습니다. 트리를 짓기 전에 멈춥니다.
  if (!isPublicRepo(info))
    throw new Error("쓰기 가능한 공개 저장소를 선택해주세요.");
  if (info.full_name?.toLowerCase() !== repoName(repo).toLowerCase())
    throw new Error("저장소가 바뀌었습니다. 팝업에서 다시 선택해주세요.");
  if (info.permissions && !info.permissions.push) throw new GithubError(403);
  const branch = info.default_branch;

  let pending = files;
  let head = await branchHead(token, base, branch);
  if (!head) {
    // 빈 저장소는 Git 데이터 API가 받지 않습니다(409). 첫 파일을 내용 API로 만들어
    // 브랜치를 틔우고 나머지를 이어 올립니다. 이때만 커밋이 둘이 됩니다.
    const [first, ...rest] = files;
    const created = await api(
      token,
      `${base}/contents/${encodePath(first.path)}`,
      { method: "PUT", body: { message, content: toBase64(first.content) } },
    );
    if (!rest.length) return { branch, sha: created.commit.sha };
    pending = rest;
    head = await branchHead(token, base, branch);
    if (!head) throw new GithubError(409);
  }

  // 그 사이 다른 커밋이 들어와 브랜치가 앞서 나갔으면 한 번만 다시 합니다.
  for (let attempt = 1; ; attempt += 1) {
    const tree = await api(token, `${base}/git/trees`, {
      method: "POST",
      body: {
        base_tree: head.tree,
        tree: pending.map((file) => ({
          path: file.path,
          mode: "100644",
          type: "blob",
          content: file.content,
        })),
      },
    });
    if (tree.sha === head.tree) return { branch, unchanged: true };
    const commit = await api(token, `${base}/git/commits`, {
      method: "POST",
      body: { message, tree: tree.sha, parents: [head.sha] },
    });
    try {
      await api(token, `${base}/git/refs/heads/${encodePath(branch)}`, {
        method: "PATCH",
        body: { sha: commit.sha },
      });
      return { branch, sha: commit.sha };
    } catch (error) {
      const moved = error instanceof GithubError && error.status === 422;
      if (!moved || attempt >= 2) throw error;
      head = await branchHead(token, base, branch);
    }
  }
}

function isPublicRepo(repo) {
  return repo.visibility === "public" && !repo.private && !repo.archived;
}

/** 브랜치 끝 커밋과 그 트리입니다. 빈 저장소면 null입니다. */
async function branchHead(token, base, branch) {
  try {
    const ref = await api(token, `${base}/git/ref/heads/${encodePath(branch)}`);
    const commit = await api(token, `${base}/git/commits/${ref.object.sha}`);
    return { sha: commit.sha, tree: commit.tree.sha };
  } catch (error) {
    if (error instanceof GithubError && error.status === 409) return null;
    throw error;
  }
}

/**
 * 저장된 토큰으로 일을 합니다. GitHub가 토큰을 거절하면(401) 토큰만 버리고 고른 저장소는
 * 남깁니다. 같은 계정으로 다시 연결하면 그대로 이어 씁니다.
 */
async function withToken(work) {
  let github = await getGithub();
  if (!github?.token) {
    github = await renewQuietly(github);
    if (!github) throw disconnected("GitHub 저장소를 먼저 연결해주세요.");
  }
  try {
    return await work(github.token, github);
  } catch (error) {
    if (!(error instanceof GithubError && error.status === 401))
      throw new Error(explain(error));
    // 토큰이 거절됐습니다. 창 없이 새로 받아 한 번만 더 합니다.
    await forgetRejectedToken(github);
    const renewed = await renewQuietly(github);
    if (!renewed)
      throw disconnected("GitHub 연결이 풀렸습니다. 저장소를 다시 연결해주세요.");
    try {
      return await work(renewed.token, renewed);
    } catch (retryError) {
      if (retryError instanceof GithubError && retryError.status === 401) {
        await forgetRejectedToken(renewed);
        throw disconnected("GitHub 연결이 풀렸습니다. 저장소를 다시 연결해주세요.");
      }
      throw new Error(explain(retryError));
    }
  }
}

/**
 * 연결이 풀려 할 수 없다는 오류입니다. 카드는 이 표시를 보고 ‘다시 올리기’ 대신
 * ‘GitHub 다시 연결’을 띄웁니다.
 */
function disconnected(message) {
  const error = new Error(message);
  error.reconnect = true;
  return error;
}

let restoring = null;
export async function restoreGithubConnection(login) {
  const github = await getGithub();
  if (github?.login !== login) return false;
  if (restoring?.login === login) return restoring.result;
  const active = { login, result: renewQuietly(github).then(Boolean) };
  restoring = active;
  try {
    return await active.result;
  } finally {
    if (restoring === active) restoring = null;
  }
}

/**
 * 거절된 토큰 대신 창 없이 새 토큰을 받아 간직합니다. 받지 못하면 null입니다.
 *
 * GitHub 토큰은 이렇게 죽습니다. OAuth 앱에 토큰 만료를 켜 두면 8시간 뒤 만료되고, 같은 권한
 * 조합의 토큰이 10개를 넘으면 가장 오래 쓰지 않은 것부터 끊깁니다. 웹이든 확장이든 로그인할
 * 때마다 새 토큰이 생기고, 한 번 public_repo를 허락한 뒤로는 모든 로그인이 그 권한으로
 * 발급됩니다. 만료된 토큰을 갱신하려면 client secret이 있어야 해서 확장은 새로 받습니다.
 *
 * 앱을 이미 허락했고 github.com에 로그인돼 있으면 GitHub가 묻지 않고 돌려보내 창 없이
 * 끝납니다. github.com에 다른 계정으로 로그인돼 있으면 그 토큰은 쓰지 않습니다 — 도장
 * 계정까지 조용히 바뀌면 안 됩니다. 같은 계정일 때만 도장 세션도 새것으로 간직합니다.
 */
async function renewQuietly(github) {
  if (!github?.login) return null;
  try {
    const session = await authorizeQuietly(REPO_SCOPE);
    const token = session.provider_token;
    if (!token) return null;
    const { data: user } = await send(token, "/user");
    if (user?.login !== github.login) return null;
    const current = await getGithub();
    if (current?.login !== github.login) return null;
    if (current.token && current.token !== github.token) return current;
    await keepSession(session);
    await saveGithubToken(current.login, token);
    return getGithub();
  } catch {
    return null;
  }
}

/** GitHub가 거절한 까닭을 다음에 할 일로 바꿔 말합니다. */
function explain(error) {
  if (error instanceof GithubError) {
    if (error.status === 403 && /rate limit/i.test(error.message))
      return "GitHub 요청 한도를 넘었습니다. 잠시 후 다시 시도해주세요.";
    if (error.status === 403 || error.status === 404)
      return "이 저장소에 쓸 수 없습니다. 저장소를 다시 골라주세요.";
    if (error.status === 409 || error.status === 422)
      return "그 사이 저장소가 바뀌어 올리지 못했습니다. 다시 시도해주세요.";
    return "GitHub가 요청을 받지 않았습니다. 잠시 후 다시 시도해주세요.";
  }
  // fetch 자체가 실패하면 TypeError가 옵니다.
  if (error instanceof TypeError)
    return "GitHub에 닿지 못했습니다. 인터넷 연결을 확인하고 다시 시도해주세요.";
  return error?.message || "GitHub에 올리지 못했습니다.";
}
