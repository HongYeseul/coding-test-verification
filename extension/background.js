import { signOut } from "./auth.js";
import {
  chooseRepoByName,
  connectGithub,
  disconnectGithub,
  createAndChooseRepo,
  githubState,
  repoNames,
  restoreGithubConnection,
  uploadSolution,
} from "./github.js";
import { injectIntoOpenTabs } from "./inject.js";
import { readable } from "./errors.js";
import { chooseDestination, connectProof, proofState, recordingConsent, setRecording, submitProof } from "./proofs.js";
import { baekjoonPending, clearBaekjoonPending, clearBaekjoonTab } from "./baekjoon-pending.js";
import { protectStorage } from "./storage.js";

const storageReady = protectStorage().catch(() => false);
async function accountState() {
  const [github, proof] = await Promise.all([githubState(), proofState()]);
  return { ...github, ...proof };
}

async function captureTarget() {
  const consent = await recordingConsent();
  if (!consent) return null;
  const initial = await accountState();
  const { destination, githubLogin, repo } = initial;
  let current = initial;
  if (destination !== "proof" && githubLogin && repo &&
      (!initial.connected || (destination === "both" && !initial.proofUserId))) {
    if (!(await restoreGithubConnection(githubLogin))) return null;
    current = await accountState();
    if (current.destination !== destination || current.repo !== repo || current.githubLogin !== githubLogin ||
        (initial.proofUserId && current.proofUserId !== initial.proofUserId) || (await recordingConsent()) !== consent) return null;
  }
  const { connected, proofUserId } = current;
  if (destination !== "proof" && (!connected || !repo || !githubLogin)) return null;
  if (destination !== "github" && !proofUserId) return null;
  return { consent, destination, githubLogin, repo, proofUserId };
}

async function requireTarget(target, action) {
  const consent = await recordingConsent();
  const current = await accountState();
  if (!consent || target?.consent !== consent || target.destination !== current.destination ||
      current.destination === (action === "github" ? "proof" : "github") ||
      (action === "github" && (target.repo !== current.repo || target.githubLogin !== current.githubLogin)) ||
      (action === "proof" && current.proofUserId && target.proofUserId !== current.proofUserId)) {
    throw new Error("자동 기록 설정이나 계정이 바뀌었습니다. 팝업을 확인하고 다시 제출해주세요.");
  }
  if (action === "proof" && !current.proofUserId)
    throw Object.assign(new Error("도장 계정으로 다시 로그인해주세요."), { reconnect: true });
}

const BOJ = ["acmicpc.net", "www.acmicpc.net"];
const PROBLEMS = /^\/problems\/([a-z0-9][a-z0-9-]*)(?:\/.*)?$/;
function readUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function page(sender) {
  if (!Number.isInteger(sender.tab?.id) || sender.frameId !== 0) return null;
  const url = readUrl(sender.url);
  if (!url) return null;
  const { hostname, pathname } = url;
  if (BOJ.includes(hostname)) {
    if (url.searchParams.has("contest_id")) return null;
    const problem = pathname.match(/^\/(problem|submit)\/(\d+)\/?$/);
    if (problem) return { hostname: "acmicpc.net", kind: problem[1], id: problem[2] };
    if (pathname === "/status" && url.searchParams.get("from_mine") === "1") {
      const id = url.searchParams.get("problem_id");
      if (/^\d+$/.test(id ?? "")) return { hostname: "acmicpc.net", kind: "status", id };
    }
  }
  if (hostname === "school.programmers.co.kr") {
    const id = pathname.match(/^\/learn\/courses\/30\/lessons\/(\d+)\/?$/)?.[1];
    if (id) return { hostname, id };
  }
  if (hostname === "leetcode.com" || hostname === "neetcode.io") {
    const id = pathname.match(PROBLEMS)?.[1];
    if (id) return { hostname, id };
    return { hostname };
  }
  return null;
}

function matchesProblem(source, value) {
  const url = readUrl(value);
  if (!url || url.hostname !== source.hostname || !source.id || url.search || url.hash) return false;
  if (source.hostname === "acmicpc.net") return source.kind === "status" && url.pathname === `/problem/${source.id}`;
  if (source.hostname === "school.programmers.co.kr") return url.pathname === `/learn/courses/30/lessons/${source.id}`;
  return url.pathname === `/problems/${source.id}`;
}

const validText = (value, limit) => typeof value === "string" && value.length <= limit && Boolean(value.trim());
const validCode = (value) => validText(value, 512_000);
const validKey = (value) => typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const bojKinds = new Map([
  ["boj-problem", "problem"], ["boj-submit", "submit"], ["boj-pending", "status"],
  ["boj-match", "status"], ["boj-finish", "status"],
]);

async function openInitialSetup({ reason }) {
  if (reason !== "install" && reason !== "update") return;
  if ((await storageReady) === false) return;
  const local = chrome.storage.local;
  const saved = await local.get(["dojang.setupShown", "dojang.recording", "dojang.github", "dojang.proofGroup"]);
  if (saved["dojang.setupShown"]) return;
  // 기존 사용자가 직접 설정했거나 기록을 꺼 둔 경우에는 다시 안내하지 않습니다.
  if (reason === "update" && (Object.hasOwn(saved, "dojang.recording") ||
      saved["dojang.github"]?.repo || saved["dojang.proofGroup"])) return;
  await chrome.tabs.create({ url: chrome.runtime.getURL("setup.html") });
  await local.set({ "dojang.setupShown": true });
}

chrome.runtime.onInstalled.addListener((details) => {
  void injectIntoOpenTabs(details);
  void openInitialSetup(details).catch(() => {});
});
chrome.tabs.onRemoved.addListener((tabId) => void clearBaekjoonTab(tabId).catch(() => {}));

// 여러 탭에서 동시에 정답이 나와도 같은 저장소의 커밋을 순서대로 올립니다.
let uploads = Promise.resolve();
function enqueueUpload(input) {
  const pending = uploads.then(async () => {
    await requireTarget(input.target, "github");
    return uploadSolution(input);
  });
  uploads = pending.catch(() => {});
  return pending;
}

async function notifyRecordingChanged(enabled) {
  if (!enabled) await clearBaekjoonPending();
  const urls = chrome.runtime.getManifest().content_scripts.flatMap((script) => script.matches);
  const tabs = await chrome.tabs.query({ url: [...new Set(urls)] }).catch(() => []);
  await Promise.allSettled(tabs.map(({ id }) => chrome.tabs.sendMessage(id, {
    type: "recording-changed", enabled,
  })));
}

const TASKS = new Map([
  [
    "push-code",
    { run: enqueueUpload, fallback: "저장소에 올리지 못했습니다." },
  ],
  [
    "disconnect-github",
    {
      run: async () => {
        const { destination } = await proofState();
        await chooseDestination({ destination });
        await signOut();
        await disconnectGithub();
        await clearBaekjoonPending();
        return githubState();
      },
      fallback: "로그아웃하지 못했습니다.",
    },
  ],
  [
    "connect-github",
    { run: connectGithub, fallback: "GitHub 연결을 마치지 못했습니다." },
  ],
  [
    "github-state",
    {
      run: async () => ({
        ...await accountState(),
        recordingEnabled: Boolean(await recordingConsent()),
      }),
      fallback: "GitHub 연결 상태를 읽지 못했습니다.",
    },
  ],
  [
    "connect-proof",
    { run: connectProof, fallback: "도장 계정으로 로그인하지 못했습니다." },
  ],
  [
    "choose-destination",
    { run: async (message) => {
      const { destination, changed } = await chooseDestination(message);
      if (changed) await notifyRecordingChanged(false);
      return { destination };
    }, fallback: "도장 찍기 설정을 저장하지 못했습니다." },
  ],
  [
    "set-recording",
    { run: async (message) => {
      const result = await setRecording(message);
      await notifyRecordingChanged(result.enabled);
      return result;
    }, fallback: "자동 기록 설정을 저장하지 못했습니다." },
  ],
  [
    "submit-proof",
    { run: async (input) => {
      await requireTarget(input.target, "proof");
      return submitProof({ ...input, expectedUserId: input.target.proofUserId });
    }, fallback: "도장을 찍지 못했습니다." },
  ],
  [
    "list-repos",
    { run: repoNames, fallback: "저장소 목록을 불러오지 못했습니다." },
  ],
  [
    "choose-repo",
    {
      run: ({ repo }) => chooseRepoByName(repo),
      fallback: "저장소를 고르지 못했습니다.",
    },
  ],
  [
    "create-repo",
    {
      run: ({ name }) => createAndChooseRepo(name),
      fallback: "저장소를 만들지 못했습니다.",
    },
  ],
]);

const settingsOnly = new Set(["github-state", "disconnect-github", "choose-destination", "set-recording", "choose-repo", "create-repo", "list-repos"]);
const contentOnly = new Set(["push-code", "submit-proof"]);

function messageTask(message, sender) {
  const type = message?.type;
  if (sender.id !== chrome.runtime.id) return null;
  const popup = sender.url === chrome.runtime.getURL("popup.html") && !sender.tab;
  const setup = sender.url === chrome.runtime.getURL("setup.html") && Number.isInteger(sender.tab?.id) && sender.frameId === 0;
  if (popup || setup) return contentOnly.has(type) ? null : TASKS.get(type);
  const source = page(sender);
  if (!source || settingsOnly.has(type)) return null;
  if (type === "capture-enabled") return { run: async () => ({ enabled: Boolean(await recordingConsent()) }) };
  if (type === "capture-target" && source.id) return { run: async () => ({ target: await captureTarget() }) };
  if (bojKinds.has(type)) {
    if (source.hostname !== "acmicpc.net" || bojKinds.get(type) !== source.kind) return null;
    if (type === "boj-problem" && (message.problem?.id !== source.id || !validText(message.problem?.title, 160))) return null;
    if (type === "boj-submit" && (message.id !== source.id || !validText(message.user, 100) ||
        !validCode(message.code) || !validText(message.language, 100) || !Number.isFinite(message.sentAt) ||
        Math.abs(Date.now() - message.sentAt) > 60_000)) return null;
    if (type === "boj-match" && (!validKey(message.recordKey) || !/^solution-\d+$/.test(message.solutionId))) return null;
    if (type === "boj-finish" && !validKey(message.recordKey)) return null;
    return { run: async () => {
      if (!(await recordingConsent()) && type !== "boj-finish") return {};
      if (type === "boj-problem" && (await proofState()).destination === "proof") return {};
      return baekjoonPending(type, message, sender.tab.id, captureTarget, source.id);
    } };
  }
  if (!source.id) return null;
  if (contentOnly.has(type) && (!matchesProblem(source, message.problemUrl) || !validCode(message.code) ||
      !validText(message.title, 160) || (type === "submit-proof" && !validKey(message.recordKey)))) return null;
  if (type === "connect-github" || type === "connect-proof") {
    return { run: async (input) => {
      if (!(await recordingConsent())) throw new Error("팝업에서 자동 기록을 켜주세요.");
      return TASKS.get(type).run(input);
    }, fallback: TASKS.get(type).fallback };
  }
  return TASKS.get(type);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const task = messageTask(message, sender);
  if (!task) return false;
  storageReady.then((ready) => {
    if (ready === false) throw new Error("확장 프로그램의 저장소를 열지 못했습니다.");
    return task.run(message);
  }).then(sendResponse, (error) =>
    sendResponse({
      error: readable(error, task.fallback ?? "자동 기록을 처리하지 못했습니다."),
      // 저장소 연결이 풀려 못 했으면 카드가 ‘GitHub 다시 연결’을 띄웁니다.
      ...(error?.reconnect ? { reconnect: true } : {}),
    }),
  );
  // 비동기로 답하므로 채널을 열어둡니다.
  return true;
});
