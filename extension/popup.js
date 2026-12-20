import { CONFIG } from "./config.js";
import { availableUpdate } from "./updates.js";

const view = Object.fromEntries(
  ["connect", "settings", "repo", "repo-link", "create", "repo-name", "create-button", "signout", "status",
    "destination", "recording", "recording-details", "repo-settings", "profile-link", "installed-version",
    "update-release", "update-version", "release-notes", "account", "account-name", "loading",
    "setup-form", "setup-finish", "setup-later", "setup-success", "setup-summary", "setup-close"]
    .map((id) => [id, document.getElementById(id)]),
);
const setup = Boolean(view["setup-finish"]);
const NEW_REPO = "new";
const RECORDING_DETAILS = {
  github: "풀이 코드와 문제 정보를 공개 저장소에 올립니다.",
  proof: "풀이를 내 활동에 남기고, 참여 중인 코딩 스터디에 반영합니다.",
  both: "풀이를 공개 저장소에 올리고 내 활동과 코딩 스터디에 도장을 찍습니다.",
};
const DESTINATION_LABELS = {
  github: "GitHub 커밋만",
  proof: "도장만 찍기",
  both: "GitHub 커밋 + 도장 찍기",
};
let revision = 0;
let connectAction = "connect-github";
let busy = false;
let repoAvailable = false;
let setupReady = false;

document.getElementById("seal").append(window.dojangSeal({ size: setup ? 34 : 26 }));
view["profile-link"].href = `${CONFIG.siteUrl}/settings/profile#activity`;
if (setup) {
  document.getElementById("success-seal").append(window.dojangSeal({ size: 64 }));
} else {
  const installedVersion = chrome.runtime.getManifest().version;
  view["installed-version"].textContent = `v${installedVersion}`;
  view["release-notes"].href = `${CONFIG.siteUrl}/releases`;
  void availableUpdate(installedVersion).then((release) => {
    if (!release) return;
    view["update-version"].textContent = `v${release.version} 업데이트 가능`;
    view["update-release"].href = release.url;
    view["update-release"].hidden = false;
  });
}

function say(message, bad = false) {
  view.status.textContent = message;
  view.status.hidden = !message;
  view.status.classList.toggle("error", bad);
}

async function request(message) {
  try {
    return (await chrome.runtime.sendMessage(message)) ?? { error: "요청을 마치지 못했습니다. 다시 시도해주세요." };
  } catch {
    return { error: "확장 프로그램에 연결하지 못했습니다. 설정 화면을 다시 열어주세요." };
  }
}

function selectedDestination() {
  return setup ? view.destination.querySelector("input:checked")?.value : view.destination.value;
}

function showDestination(destination) {
  if (!setup) {
    view.destination.value = destination;
    return;
  }
  for (const input of view.destination.querySelectorAll("input")) input.checked = input.value === destination;
}

function readyForSetup(state) {
  return (state.destination === "proof" || Boolean(state.connected && state.repo)) &&
    (state.destination === "github" || Boolean(state.proofUserId));
}

function updateControls() {
  view.destination.disabled = busy;
  view.connect.disabled = busy;
  view.signout.disabled = busy;
  view.repo.disabled = busy || !repoAvailable;
  view["create-button"].disabled = busy;
  view["repo-name"].disabled = busy;
  view.recording.disabled = busy || (setup && !setupReady && !view.recording.checked);
  if (setup) view["setup-finish"].disabled = busy || !setupReady || !view.recording.checked;
}

async function render() {
  const current = ++revision;
  repoAvailable = false;
  setupReady = false;
  updateControls();
  const state = await request({ type: "github-state" });
  if (current !== revision) return;
  if (state.error) {
    if (setup && view.settings.hidden) view.loading.textContent = state.error;
    return say(state.error, true);
  }
  if (setup) view.loading.hidden = true;

  const destination = state.destination;
  const proofOnly = destination === "proof";
  const connected = proofOnly ? Boolean(state.proofUserId) : state.connected;
  const needsProof = destination === "both" && state.connected && !state.proofUserId;
  connectAction = proofOnly || needsProof ? "connect-proof" : "connect-github";
  showDestination(destination);
  if (!setup) view["recording-details"].textContent = RECORDING_DETAILS[destination];
  view.recording.checked = state.recordingEnabled;
  view.settings.hidden = false;
  view.connect.hidden = connected && !needsProof;
  view.connect.textContent = needsProof ? "도장 계정으로 로그인" : !proofOnly && state.repo ? "GitHub 다시 연결" : "GitHub로 로그인";
  view["repo-settings"].hidden = proofOnly || (!setup && !state.connected);
  view["profile-link"].hidden = destination === "github" || !state.proofUserId;
  view.signout.hidden = !state.connected && !state.proofUserId && !state.repo;
  view.create.hidden = true;
  if (setup) {
    view.account.hidden = view.signout.hidden;
    view["account-name"].textContent = proofOnly
      ? (state.proofUserId ? "로그인됨" : "도장 계정으로 다시 로그인해주세요.")
      : state.githubLogin || "로그인됨";
  }
  say("");
  if (proofOnly || !state.connected) {
    if (setup && !proofOnly) {
      view.repo.replaceChildren(new Option(state.repo ?? "로그인 후 저장소 선택", ""));
      view["repo-link"].hidden = true;
    }
    setupReady = readyForSetup(state);
    updateControls();
    return;
  }

  view["repo-link"].hidden = !state.repo;
  if (state.repo) view["repo-link"].href = state.url;
  const result = await request({ type: "list-repos" });
  if (current !== revision) return;
  if (result.error) {
    connectAction = "connect-github";
    view.connect.hidden = false;
    view.connect.textContent = "GitHub 다시 연결";
    return say(result.error, true);
  }
  const repos = [...new Set([...(state.repo ? [state.repo] : []), ...result.repos])];
  view.repo.replaceChildren(
    new Option("저장소 고르기", ""),
    ...repos.map((name) => new Option(name, name)),
    new Option("새 저장소 만들기…", NEW_REPO),
  );
  view.repo.value = state.repo ?? "";
  repoAvailable = true;
  setupReady = readyForSetup(state);
  updateControls();
  say(state.repo ? "" : "풀이를 올릴 저장소를 선택해주세요.");
}

async function changeSettings(message, progress = "") {
  if (busy) return;
  busy = true;
  ++revision;
  updateControls();
  if (progress) say(progress);
  const result = await request(message);
  // 저장소 생성에 실패했을 때 입력한 이름을 다시 쓸 수 있습니다.
  if (!result.error || message.type !== "create-repo") await render();
  busy = false;
  updateControls();
  if (result.error) say(result.error, true);
}

view.connect.addEventListener("click", () => {
  // 로그인 창 때문에 팝업이 닫혀도 background에서 연결을 마칩니다.
  const progress = setup ? "GitHub 창에서 권한을 허용해주세요." : "GitHub 창에서 권한을 허용해주세요. 창이 닫히면 도장 아이콘을 다시 눌러주세요.";
  void changeSettings({ type: connectAction }, progress);
});

view.repo.addEventListener("change", () => {
  view.create.hidden = view.repo.value !== NEW_REPO;
  setupReady = false;
  updateControls();
  if (view.repo.value === NEW_REPO) return view["repo-name"].focus();
  if (!view.repo.value) return say("풀이를 올릴 저장소를 선택해주세요.");
  void changeSettings({ type: "choose-repo", repo: view.repo.value });
});

view["create-button"].addEventListener("click", () => {
  void changeSettings({ type: "create-repo", name: view["repo-name"].value });
});

view.destination.addEventListener("change", () => {
  void changeSettings({ type: "choose-destination", destination: selectedDestination() });
});

view.signout.addEventListener("click", () => {
  void changeSettings({ type: "disconnect-github" });
});

view.recording.addEventListener("change", () => {
  void changeSettings({ type: "set-recording", enabled: view.recording.checked });
});

if (setup) {
  async function closeSetup() {
    const tab = await chrome.tabs.getCurrent();
    if (Number.isInteger(tab?.id)) await chrome.tabs.remove(tab.id);
  }

  view["setup-later"].addEventListener("click", () => void closeSetup());
  view["setup-close"].addEventListener("click", () => void closeSetup());
  view["setup-finish"].addEventListener("click", async () => {
    if (busy || !setupReady) return;
    busy = true;
    updateControls();
    const state = await request({ type: "github-state" });
    if (state.error || !readyForSetup(state) || !state.recordingEnabled) {
      await render();
      busy = false;
      updateControls();
      return say(state.error ?? "자동 기록 설정을 확인해주세요.", true);
    }
    const details = [["기록 방식", DESTINATION_LABELS[state.destination]]];
    if (state.destination !== "proof") details.push(["저장소", state.repo]);
    details.push(["자동 기록", "켜짐"]);
    view["setup-summary"].replaceChildren(...details.flatMap(([label, value]) => {
      const term = document.createElement("dt");
      const description = document.createElement("dd");
      term.textContent = label;
      description.textContent = value;
      return [term, description];
    }));
    view["setup-form"].hidden = true;
    view["setup-success"].hidden = false;
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (busy) return;
  if ((area === "local" || area === "session") &&
      (changes["dojang.github"] || changes["dojang.session"] || changes["dojang.destination"] || changes["dojang.recording"])) void render();
});
void render();
