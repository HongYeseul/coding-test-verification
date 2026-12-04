import { CONFIG } from "./config.js";
import { availableUpdate } from "./updates.js";

const view = Object.fromEntries(
  ["connect", "settings", "repo", "repo-link", "create", "repo-name", "create-button", "signout", "status",
    "destination", "recording", "recording-details", "repo-settings", "profile-link", "installed-version",
    "update-release", "update-version", "release-notes"]
    .map((id) => [id, document.getElementById(id)]),
);
const NEW_REPO = "new";
const RECORDING_DETAILS = {
  github: "풀이 코드와 문제 정보를 공개 저장소에 올립니다.",
  proof: "풀이를 내 활동에 남기고, 참여 중인 코딩 스터디에 반영합니다.",
  both: "풀이를 공개 저장소에 올리고 내 활동과 코딩 스터디에 도장을 찍습니다.",
};
let revision = 0;
let destination = "github";
let connectAction = "connect-github";

document.getElementById("seal").append(window.dojangSeal({ size: 26 }));
const installedVersion = chrome.runtime.getManifest().version;
view["installed-version"].textContent = `v${installedVersion}`;
view["release-notes"].href = `${CONFIG.siteUrl}/releases`;
view["profile-link"].href = `${CONFIG.siteUrl}/settings/profile#activity`;
void availableUpdate(installedVersion).then((release) => {
  if (!release) return;
  view["update-version"].textContent = `v${release.version} 업데이트 가능`;
  view["update-release"].href = release.url;
  view["update-release"].hidden = false;
});

function say(message, bad = false) {
  view.status.textContent = message;
  view.status.hidden = !message;
  view.status.classList.toggle("error", bad);
}

async function request(message) {
  try {
    return (await chrome.runtime.sendMessage(message)) ?? { error: "요청을 마치지 못했습니다. 다시 시도해주세요." };
  } catch {
    return { error: "확장 프로그램에 연결하지 못했습니다. 팝업을 다시 열어주세요." };
  }
}

async function render() {
  const current = ++revision;
  const state = await request({ type: "github-state" });
  if (current !== revision) return;
  if (state.error) return say(state.error, true);

  destination = state.destination;
  const proofOnly = destination === "proof";
  const connected = proofOnly ? Boolean(state.proofUserId) : state.connected;
  const needsProof = destination === "both" && state.connected && !state.proofUserId;
  connectAction = proofOnly || needsProof ? "connect-proof" : "connect-github";
  view.destination.value = destination;
  view["recording-details"].textContent = RECORDING_DETAILS[destination];
  view.recording.checked = state.recordingEnabled;
  view.settings.hidden = false;
  view.connect.hidden = connected && !needsProof;
  view.connect.textContent = needsProof ? "도장 계정으로 로그인" : !proofOnly && state.repo ? "GitHub 다시 연결" : "GitHub로 로그인";
  view["repo-settings"].hidden = proofOnly || !state.connected;
  view["profile-link"].hidden = destination === "github" || !state.proofUserId;
  view.signout.hidden = !state.connected && !state.proofUserId && !state.repo;
  view.create.hidden = true;
  say("");
  if (proofOnly || !state.connected) return;

  view["repo-link"].hidden = !state.repo;
  if (state.repo) view["repo-link"].href = state.url;
  view.repo.disabled = true;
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
  view.repo.disabled = false;
  say(state.repo ? "" : "풀이를 올릴 저장소를 선택해주세요.");
}

view.connect.addEventListener("click", async () => {
  view.connect.disabled = true;
  say("GitHub 창에서 권한을 허용해주세요. 창이 닫히면 도장 아이콘을 다시 눌러주세요.");
  // 로그인 창 때문에 팝업이 닫혀도 background에서 연결을 마칩니다.
  const result = await request({ type: connectAction });
  view.connect.disabled = false;
  if (result.error) return say(result.error, true);
  await render();
});

view.repo.addEventListener("change", async () => {
  view.create.hidden = view.repo.value !== NEW_REPO;
  if (view.repo.value === NEW_REPO) return view["repo-name"].focus();
  if (!view.repo.value) return;
  view.repo.disabled = true;
  const state = await request({ type: "choose-repo", repo: view.repo.value });
  view.repo.disabled = false;
  if (state.error) return say(state.error, true);
  await render();
});

view["create-button"].addEventListener("click", async () => {
  view["create-button"].disabled = true;
  const state = await request({ type: "create-repo", name: view["repo-name"].value });
  view["create-button"].disabled = false;
  if (state.error) return say(state.error, true);
  await render();
});

view.destination.addEventListener("change", async () => {
  view.destination.disabled = true;
  view.recording.disabled = true;
  const result = await request({ type: "choose-destination", destination: view.destination.value });
  if (result.error) {
    view.destination.value = destination;
    say(result.error, true);
  } else {
    await render();
  }
  view.destination.disabled = false;
  view.recording.disabled = false;
});

view.signout.addEventListener("click", async () => {
  const result = await request({ type: "disconnect-github" });
  if (result.error) return say(result.error, true);
  await render();
});

view.recording.addEventListener("change", async () => {
  const enabled = view.recording.checked;
  view.recording.disabled = true;
  view.destination.disabled = true;
  const result = await request({ type: "set-recording", enabled });
  view.recording.disabled = false;
  view.destination.disabled = false;
  if (result.error) {
    view.recording.checked = !enabled;
    say(result.error, true);
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if ((area === "local" || area === "session") &&
      (changes["dojang.github"] || changes["dojang.session"])) void render();
});
void render();
