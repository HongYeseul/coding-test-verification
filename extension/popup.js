import { availableUpdate, RELEASES_URL } from "./updates.js";

const view = Object.fromEntries(
  ["connect", "settings", "repo", "repo-link", "create", "repo-name", "create-button", "signout", "status",
    "destination", "proof-settings", "proof-group", "proof-status", "installed-version",
    "update-release", "update-version", "release-notes"]
    .map((id) => [id, document.getElementById(id)]),
);
const NEW_REPO = "new";
let revision = 0;
let proofRevision = 0;
let proofGroupId = null;

document.getElementById("seal").append(window.dojangSeal({ size: 26 }));
const installedVersion = chrome.runtime.getManifest().version;
view["installed-version"].textContent = `v${installedVersion}`;
view["release-notes"].href = RELEASES_URL;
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

function proofStatus(message) {
  view["proof-status"].textContent = message;
  view["proof-status"].hidden = !message;
}

async function showProofGroups() {
  const current = ++proofRevision;
  const select = view["proof-group"];
  view["proof-settings"].hidden = false;
  select.disabled = true;
  select.replaceChildren(new Option("불러오는 중…", ""));
  proofStatus("");
  const result = await request({ type: "list-proof-groups" });
  if (current !== proofRevision) return;
  select.replaceChildren(new Option("스터디 고르기", ""));
  if (result.error) {
    if (result.reconnect) {
      view.connect.hidden = false;
      view.connect.textContent = "GitHub 다시 연결";
    }
    return proofStatus(result.error);
  }
  select.append(...result.groups.map(({ name, id }) => new Option(name, id)));
  select.value = result.groups.some(({ id }) => id === proofGroupId) ? proofGroupId : "";
  select.disabled = result.groups.length === 0;
  if (select.disabled) proofStatus("참여 중인 코딩 테스트 스터디가 없습니다.");
  else if (proofGroupId && !select.value) proofStatus("도장을 찍을 스터디를 다시 골라주세요.");
}

async function render() {
  const current = ++revision;
  const state = await request({ type: "github-state" });
  if (current !== revision) return;
  if (state.error) return say(state.error, true);
  view.connect.hidden = state.connected;
  view.connect.textContent = state.repo ? "GitHub 다시 연결" : "GitHub로 로그인";
  view.settings.hidden = !state.connected;
  view.signout.hidden = !state.connected && !state.repo;
  view.create.hidden = true;
  proofGroupId = state.proofGroupId ?? null;
  view.destination.value = proofGroupId ? "both" : "github";
  view["proof-settings"].hidden = true;
  ++proofRevision;
  if (!state.connected) {
    say(state.repo ? "연결이 풀렸습니다. 다시 로그인하면 선택한 저장소를 이어서 사용합니다." : "GitHub로 로그인하고 저장소를 선택해주세요.");
    return;
  }
  if (proofGroupId) void showProofGroups();
  view["repo-link"].hidden = !state.repo;
  if (state.repo) view["repo-link"].href = state.url;
  view.repo.disabled = true;
  const result = await request({ type: "list-repos" });
  if (current !== revision) return;
  if (result.error) {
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
  const result = await request({ type: "connect-github" });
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
  if (view.destination.value === "both") return showProofGroups();
  ++proofRevision;
  view["proof-settings"].hidden = true;
  if (!proofGroupId) return;
  view.destination.disabled = true;
  const result = await request({ type: "choose-proof-group", groupId: "" });
  view.destination.disabled = false;
  if (result.error) {
    view.destination.value = "both";
    await showProofGroups();
    return say(result.error, true);
  }
  proofGroupId = null;
});

view["proof-group"].addEventListener("change", async () => {
  const select = view["proof-group"];
  if (!select.value) {
    select.value = proofGroupId ?? "";
    return;
  }
  select.disabled = view.destination.disabled = true;
  const result = await request({ type: "choose-proof-group", groupId: select.value });
  select.disabled = view.destination.disabled = false;
  if (result.error) {
    select.value = proofGroupId ?? "";
    return proofStatus(result.error);
  }
  proofGroupId = result.proofGroupId;
  proofStatus("");
});

view.signout.addEventListener("click", async () => {
  const result = await request({ type: "disconnect-github" });
  if (result.error) return say(result.error, true);
  await render();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes["dojang.github"]) void render();
});
void render();
