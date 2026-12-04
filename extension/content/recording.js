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

  const ready = request({ type: "capture-enabled" }).then((result) => {
    if (!changed) enabled = result.enabled === true;
    return enabled;
  });
  const target = () => request({ type: "capture-target" }).then((result) => result.target);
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
        const id = location.pathname.match(/^\/problems\/([a-z0-9][a-z0-9-]*)(?:\/|$)/)?.[1];
        if (submit) {
          submit(target());
        } else if (id) {
          const now = Date.now();
          for (const [key, attempt] of attempts) {
            if (now >= attempt.expires) attempts.delete(key);
          }
          const attemptId = crypto.randomUUID();
          attempts.set(attemptId, { id, target: target(), expires: now + 5 * 60_000 });
          window.dispatchEvent(new CustomEvent("dojang:submit-start", { detail: { id, attemptId } }));
        }
      }, true);
    },
  };

  if (location.hostname === "leetcode.com" || location.hostname === "neetcode.io")
    window.dojangRecording.watchSubmit();
})();
