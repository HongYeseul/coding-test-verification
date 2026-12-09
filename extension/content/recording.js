(function () {
  if (window.dojangRecording) return;

  let enabled = false;
  let changed = false;
  const attempts = new Map();
  const request = async (message) => {
    try {
      return (await chrome.runtime.sendMessage(message)) ?? {};
    } catch {
      return {};
    }
  };
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (sender.id !== chrome.runtime.id || message.type !== "recording-changed") return;
    changed = true;
    enabled = message.enabled === true;
    attempts.clear();
    window.dispatchEvent(new Event("dojang:recording-changed"));
  });

  const ready = (async () => {
    // 확장이 막 시작됐다면 첫 요청에 응답하지 못할 수 있습니다. 설정을 확인할 때까지 제출을 읽지 않습니다.
    for (const delay of [0, 250, 1000]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      if (changed) break;
      const result = await request({ type: "capture-enabled" });
      if (changed) break;
      if (typeof result.enabled === "boolean") {
        enabled = result.enabled;
        break;
      }
    }
    return enabled;
  })();
  const target = () => request({ type: "capture-target" }).then((result) => result.target);
  const isLeetCode = location.hostname === "leetcode.com";

  function startAttempt(input) {
    const id = location.pathname.match(/^\/problems\/([a-z0-9][a-z0-9-]*)(?:\/|$)/)?.[1];
    if (!id) return;

    const now = Date.now();
    for (const [key, attempt] of attempts) {
      if (now >= attempt.expires) attempts.delete(key);
    }
    const attemptId = crypto.randomUUID();
    attempts.set(attemptId, { id, target: target(), expires: now + 5 * 60_000 });
    if (isLeetCode) console.debug("[도장] 제출 입력 감지", input);
    window.dispatchEvent(new CustomEvent("dojang:submit-start", { detail: { id, attemptId } }));
  }

  window.dojangRecording = {
    enabled: () => enabled,
    ready,
    request,
    async accept(id, attemptId) {
      const attempt = attempts.get(attemptId);
      if (!enabled || !attempt || attempt.id !== id) return null;
      attempts.delete(attemptId);
      return Date.now() < attempt.expires ? attempt.target : null;
    },
    watchSubmit(submit) {
      document.addEventListener("click", (event) => {
        if (!enabled || !event.isTrusted) return;
        const button = event.target.closest?.("button, [role='button'], input[type='submit'], a.btn");
        if (!button) return;
        const label = (button.getAttribute("aria-label") || button.value || button.textContent).trim();
        if (!["Submit", "제출", "제출 후 채점하기"].includes(label) &&
            !button.matches('[data-e2e-locator="console-submit-button"]')) return;
        if (submit) submit(target());
        else startAttempt("버튼");
      }, true);
    },
  };

  if (isLeetCode || location.hostname === "neetcode.io")
    window.dojangRecording.watchSubmit();

  if (isLeetCode) {
    document.addEventListener("keydown", (event) => {
      if (!enabled || !event.isTrusted || event.isComposing || event.repeat ||
          event.key !== "Enter" || !event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      startAttempt("단축키");
    }, true);
  }
})();
