/** 정답을 감지하면 팝업에서 고른 동작을 실행합니다. */
window.dojangWorld = window.dojangWorld ?? crypto.randomUUID();
window.dojangUploads = window.dojangUploads ?? new Map();

window.dojangCard = function dojangCard({
  title, code, problemUrl, language, level, grading, catalog, statement, onStamped, recordKey, target,
}) {
  if (!target) return;
  const key = JSON.stringify([problemUrl, language, code]);
  const previous = ownCard();
  if (previous?.dojangKey === key) return;
  previous?.remove();

  const card = el("div", "dojang-card");
  card.dataset.dojang = window.dojangWorld;
  card.dojangKey = key;
  const head = el("div", "dojang-head");
  head.append(seal(), el("span", "dojang-heading", "정답입니다"), closeButton());
  const body = el("div", "dojang-body");
  const stampKey = recordKey ?? crypto.randomUUID();

  function upload() {
    const uploadKey = JSON.stringify(["github", key, target.githubLogin, target.repo]);
    return sharePending(uploadKey, () => sendToBackground({
      type: "push-code", code, title, problemUrl, language, level, grading, catalog, statement, target,
    }));
  }

  function stamp() {
    const stampUploadKey = JSON.stringify(["proof", target.proofUserId, recordKey ?? key]);
    return sharePending(stampUploadKey, () => sendToBackground(
      { type: "submit-proof", target, recordKey: stampKey, title, problemUrl, code },
      "도장을 찍지 못했습니다. 다시 시도해주세요.",
    ));
  }

  const github = target.destination !== "proof" ? row("저장소", "올리는 중…") : null;
  const proof = target.destination !== "github" ? row("도장", "찍는 중…") : null;
  const both = Boolean(github && proof);
  let remaining = both ? 2 : 1;
  function finish(heading) {
    remaining -= 1;
    if (remaining !== 0) return;
    onStamped?.();
    card.querySelector(".dojang-heading").textContent = both
      ? "저장소에 올리고 도장을 찍었습니다"
      : heading;
    countDown(card);
  }

  body.append(titleRow(title), row("코드", `${code.split("\n").length}줄 · ${code.length}자`));
  if (github) body.append(github);
  if (proof) body.append(proof);
  card.append(head, body);
  card.classList.add("dojang-result");
  document.body.append(card);
  if (proof) void stampProof(proof, stamp, finish);
  if (github) void pushToRepo(github, upload, finish);
  window.dojangConfetti?.();
};

async function sharePending(key, run) {
  let pending = window.dojangUploads.get(key);
  if (!pending) {
    pending = run();
    window.dojangUploads.set(key, pending);
  }
  try {
    return await pending;
  } finally {
    if (window.dojangUploads.get(key) === pending) window.dojangUploads.delete(key);
  }
}

/**
 * 결과를 보여주는 중인지 봅니다. 감지 쪽이 카드를 함부로 치우지 않게 하는 표시입니다.
 * 막대로 보지 않습니다. 저장소에 올리는 동안이나 실패했을 때는 막대가 없어도 결과입니다.
 */
window.dojangCardShowingResult = function dojangCardShowingResult() {
  return Boolean(ownCard()?.classList.contains("dojang-result"));
};

window.dojangCardRemove = function dojangCardRemove() {
  ownCard()?.remove();
};

/**
 * 확장과 아직 이어져 있는지 봅니다. 끊긴 스크립트에서는 chrome.runtime이 사라집니다.
 * 감지하는 쪽은 이 값이 거짓이면 스스로 멈추고, 새로 들어온 스크립트가 뒤를 잇습니다.
 */
window.dojangConnected = function dojangConnected() {
  return Boolean(chrome.runtime?.id);
};

/** 이 세계가 띄운 카드입니다. 끊긴 옛 스크립트가 남긴 카드는 건드리지 않습니다. */
function ownCard() {
  return document.querySelector(
    `.dojang-card[data-dojang="${window.dojangWorld}"]`,
  );
}

/**
 * 할 일을 백그라운드에 맡깁니다. 답을 받지 못해도 올리는 중에 멈춰 있지
 * 않도록 실패를 결과로 바꿔 돌려줍니다. failure는 무엇을 못 했는지 말하는 문장입니다.
 */
async function sendToBackground(
  message,
  failure = "저장소에 올리지 못했습니다. 다시 시도해주세요.",
) {
  try {
    return (await chrome.runtime.sendMessage(message)) ?? { error: failure };
  } catch {
    // 확장을 새 버전으로 바꾸기 전에 떠 있던 카드는 보낼 곳을 잃습니다.
    return {
      error: window.dojangConnected()
        ? failure
        : "확장 프로그램이 새 버전으로 바뀌어 이 카드는 쓸 수 없습니다. 페이지를 새로고침한 뒤 다시 제출해주세요.",
    };
  }
}

/** 카드 아래 안내 줄에 쓰는 함수를 돌려줍니다. 빈 문장이면 줄을 숨깁니다. */
function teller(note) {
  return function tell(text, bad = false) {
    note.textContent = text;
    note.hidden = !text;
    note.classList.toggle("dojang-bad", bad);
  };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function row(name, value) {
  const line = el("div", "dojang-row");
  line.append(el("span", null, name), el("span", null, value));
  return line;
}

/** 문제 줄입니다. 제목이 길면 말줄임표로 줄어드니 마우스를 올리면 전체가 보이게 합니다. */
function titleRow(title) {
  const line = row("문제", title || "제목 없음");
  line.lastChild.title = title || "";
  return line;
}

function seal() {
  const node = el("span", "dojang-seal");
  node.setAttribute("aria-hidden", "true");
  node.append(window.dojangSeal({ size: 22 }));
  return node;
}

function closeButton() {
  const button = el("button", "dojang-close", "×");
  button.type = "button";
  button.setAttribute("aria-label", "닫기");
  button.addEventListener("click", window.dojangCardRemove);
  return button;
}

/**
 * 저장소에 올리고 그 줄을 결과로 바꿉니다. 실패하면 이유와 다음 할 일을 카드 맨 아래에
 * 둡니다 — 줄 사이에 끼우면 찍기 전과 줄 순서가 달라집니다. 연결이 풀려 못 올렸으면
 * ‘다시 올리기’ 대신 ‘GitHub 다시 연결’을 두고, 연결되면 바로 이어 올립니다.
 */
async function pushToRepo(line, upload, finish) {
  const value = line.lastChild;
  value.classList.remove("dojang-bad");
  value.textContent = "올리는 중…";
  const result = await upload();
  if (result.error) {
    value.textContent = "올리지 못했습니다";
    value.classList.add("dojang-bad");
    const note = el("p", "dojang-note dojang-bad", result.error);
    const tell = teller(note);
    const action = el(
      "button",
      "dojang-secondary",
      result.reconnect ? "GitHub 다시 연결" : "다시 올리기",
    );
    action.type = "button";
    action.addEventListener("click", async (event) => {
      if (!event.isTrusted) return;
      action.disabled = true;
      if (result.reconnect) {
        action.textContent = "연결하는 중…";
        tell("GitHub 창에서 권한을 허용해주세요.");
        const connected = await sendToBackground(
          { type: "connect-github" },
          "GitHub 연결을 마치지 못했습니다. 다시 시도해주세요.",
        );
        if (connected.error) {
          action.disabled = false;
          action.textContent = "GitHub 다시 연결";
          tell(connected.error, true);
          return;
        }
        if (!connected.repo) {
          action.remove();
          tell("계정이 바뀌었습니다. 팝업에서 저장소를 고르고 다시 제출해주세요.", true);
          return;
        }
      }
      note.remove();
      action.remove();
      void pushToRepo(line, upload, finish);
    });
    line.parentElement.append(note, action);
    return;
  }
  const link = el(
    "a",
    null,
    result.unchanged ? `${result.repo} · 바뀐 것 없음` : result.repo,
  );
  link.href = result.url;
  link.target = "_blank";
  link.rel = "noopener";
  value.replaceChildren(link);
  finish("저장소에 올렸습니다");
}

async function stampProof(line, stamp, finish) {
  const value = line.lastChild;
  value.classList.remove("dojang-bad");
  value.textContent = "찍는 중…";
  const result = await stamp();
  if (!result.error) {
    const groups = result.groupCount
      ? `스터디 ${result.groupCount}곳에 반영${result.pendingCount ? ` · 검수 대기 ${result.pendingCount}곳` : ""}`
      : "내 활동에 기록";
    const link = el("a", null, groups);
    link.href = result.url;
    link.target = "_blank";
    link.rel = "noopener";
    value.replaceChildren(link);
    finish("도장을 찍었습니다");
    return;
  }

  value.textContent = "도장을 찍지 못했습니다";
  value.classList.add("dojang-bad");
  const note = el("p", "dojang-note dojang-bad", result.error);
  const action = el("button", "dojang-secondary", result.reconnect ? "도장 계정으로 로그인" : "도장 다시 찍기");
  action.type = "button";
  action.addEventListener("click", async (event) => {
    if (!event.isTrusted) return;
    action.disabled = true;
    if (result.reconnect) {
      const connected = await sendToBackground({ type: "connect-proof" }, "도장 계정으로 로그인하지 못했습니다.");
      if (connected.error) {
        note.textContent = connected.error;
        action.disabled = false;
        return;
      }
    }
    note.remove();
    action.remove();
    void stampProof(line, stamp, finish);
  });
  line.parentElement.append(note, action);
}

/** 5초 뒤에 사라집니다. 그 사이 닫고 새 카드가 떴으면 새 카드는 건드리지 않습니다. */
function countDown(card) {
  hold(card);
  // 움직임을 줄이기로 한 사용자에게는 막대가 움직이지 않으므로 시간으로 지웁니다.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    card.dojangCountdown = setTimeout(() => card.remove(), 5000);
    return;
  }
  const timer = el("div", "dojang-timer");
  card.append(timer);
  timer.addEventListener("animationend", () => card.remove());
}

/** 사라지기를 멈춥니다. 사용자가 카드에서 무언가를 하는 동안 카드가 없어지면 안 됩니다. */
function hold(card) {
  clearTimeout(card.dojangCountdown);
  card.querySelector(".dojang-timer")?.remove();
}
