/** 백준이 열어 준 제출 양식과 내 제출 화면에서 같은 제출을 확인합니다. */
(function () {
  if (window.dojangBaekjoonWatching) return;
  window.dojangBaekjoonWatching = true;

  const recording = window.dojangRecording;
  const SUBMIT_TIMEOUT = 2 * 60_000;
  const MAX_WAIT = 20 * 60_000;

  try {
    sessionStorage.removeItem("dojang.baekjoon.problem");
    sessionStorage.removeItem("dojang.baekjoon.pending");
  } catch {
    // 이전 버전에서 남긴 값은 페이지 저장소에 접근할 수 있을 때 지웁니다.
  }
  const profile = () => document.querySelector("a.username[href^='/user/']")?.getAttribute("href");
  const text = (element) => element?.textContent.trim() ?? "";

  function rememberProblem(id) {
    const body = document.getElementById("problem-body");
    const title = text(document.getElementById("problem_title"));
    if (!body || !title) return;
    const parts = [];
    for (const section of body.querySelectorAll("section")) {
      // 힌트와 예제 소스 링크는 제외하고 지문과 공개 입출력 예제만 읽습니다.
      if (!/^(description|input|output|limit|subtask\d*|sample(?:input|output)\d+)$/.test(section.id)) continue;
      const content = section.querySelector(".problem-text, pre.sampledata");
      if (!content?.textContent.trim() && !content?.querySelector("img")) continue;
      const tree = window.dojangStatementTree(content);
      if (!tree) return;
      const heading = section.querySelector("h2")?.cloneNode(true);
      heading?.querySelectorAll("button").forEach((button) => button.remove());
      parts.push({ tag: "h2", kids: [text(heading)] }, content.matches("pre")
        ? { tag: "pre", kids: [content.textContent] }
        : tree);
    }
    void recording.request({ type: "boj-problem", problem: {
      id, title: title.slice(0, 160), statement: parts.length ? { tag: "div", kids: parts } : null,
    } });
  }

  function watchSubmit(id) {
    const form = document.getElementById("submit_form");
    if (!form || form.action !== location.origin + location.pathname || form.method !== "post") return;

    let clickedAt = null;
    form.addEventListener("click", (event) => {
      if (!recording.enabled() || !event.isTrusted || !event.target.closest("#submit_button")) return;
      // 백준은 제출 버튼을 누른 뒤 보안 확인을 마치고 양식을 전송할 수 있습니다.
      clickedAt = Date.now();
    }, true);
    form.addEventListener("formdata", (event) => {
      const click = clickedAt;
      clickedAt = null;
      if (!recording.enabled() || click === null || Date.now() - click > SUBMIT_TIMEOUT) return;
      const code = event.formData.get("source");
      const language = text(form.querySelector("#language option:checked"));
      const user = profile();
      if (typeof code !== "string" || !code.trim() || !language || !user) return;

      void recording.request({ type: "boj-submit", id, user, code, language, sentAt: Date.now() });
    });
  }

  function watchResult(pending) {
    const params = new URLSearchParams(location.search);
    const user = profile();
    if (!user || user !== pending.user || params.get("from_mine") !== "1"
      || params.get("problem_id") !== pending.id || `/user/${params.get("user_id")}` !== user) return;

    const table = document.getElementById("status-table");
    if (!table) return;
    const code = pending.code.replace(/\r\n?/g, "\n");
    const bytes = new TextEncoder().encode(code).length;
    const formBytes = bytes + (code.match(/\n/g)?.length ?? 0);
    const normalizeLanguage = (name) => name.replace(/\s+/g, "").toLowerCase();
    let solutionId = pending.solutionId;

    function matches(row) {
      const number = row.id.match(/^solution-(\d+)$/)?.[1];
      if (!number || row.querySelector("a[href^='/user/']")?.getAttribute("href") !== user) return false;
      if (!row.querySelector(`a.problem_title[href="/problem/${pending.id}"]`)) return false;
      const language = text(row.querySelector(`a[href="/source/${number}"]`));
      if (normalizeLanguage(language) !== normalizeLanguage(pending.language)) return false;
      const length = Number(text(row.querySelector(".b-text")?.parentElement));
      if (length !== bytes && length !== formBytes) return false;
      const submittedAt = Number(row.querySelector(".real-time-update")?.dataset.timestamp) * 1000;
      return submittedAt >= pending.sentAt - 5000 && submittedAt <= pending.sentAt + 60_000;
    }

    const observer = new MutationObserver(check);
    const timeout = setTimeout(finish, Math.max(0, pending.sentAt + MAX_WAIT - Date.now()));
    let finished = false;

    function finish() {
      finished = true;
      observer.disconnect();
      clearTimeout(timeout);
      void recording.request({ type: "boj-finish", recordKey: pending.recordKey });
    }

    function check() {
      if (finished) return;
      if (!window.dojangConnected() || !recording.enabled()) return finish();
      if (!solutionId) {
        const rows = [...table.querySelectorAll("tbody tr[id^='solution-']")].filter(matches);
        if (rows.length !== 1) return;
        solutionId = rows[0].id;
        void recording.request({ type: "boj-match", solutionId, recordKey: pending.recordKey });
      }
      const row = document.getElementById(solutionId);
      const result = row?.querySelector(".result-text");
      if (!result) return;
      // 서브태스크 만점은 정답 문구 대신 100점으로 표시됩니다.
      const verdict = text(result).match(/^(?:(?:맞았습니다!!|Accepted)(?:\s+\((\d+)\/(\d+)\))?|100\s*점)$/i);
      if (!result.classList.contains("result-ac") || !verdict || verdict[1] !== verdict[2]) return;

      const problem = row.querySelector(".problem_title");
      const tier = row.querySelector(".solvedac-tier")?.getAttribute("src")?.match(/\/(\d+)\.svg(?:\?.*)?$/)?.[1];
      finish();
      window.dojangCard({
        title: pending.problem?.title || problem?.getAttribute("data-original-title") || problem?.title || "",
        problemUrl: `https://acmicpc.net/problem/${pending.id}`,
        code: pending.code,
        language: pending.language,
        level: tier,
        grading: {
          accepted: true,
          time: row.querySelector(".ms-text") ? `${text(row.querySelector(".time"))} ms` : "",
          memory: row.querySelector(".kb-text") ? `${text(row.querySelector(".memory"))} KB` : "",
        },
        statement: pending.problem?.statement,
        recordKey: pending.recordKey,
        target: pending.target,
      });
    }

    observer.observe(table, { attributes: true, childList: true, subtree: true });
    check();
  }

  const problemId = location.pathname.match(/^\/problem\/(\d+)\/?$/)?.[1];
  const submitId = location.pathname.match(/^\/submit\/(\d+)\/?$/)?.[1];
  if (problemId) {
    const cache = async () => {
      if (!recording.enabled()) return;
      const { target } = await recording.request({ type: "capture-target" });
      if (target && target.destination !== "proof" && recording.enabled()) rememberProblem(problemId);
    };
    void recording.ready.then(cache);
    window.addEventListener("dojang:recording-changed", cache);
  } else if (submitId && !new URLSearchParams(location.search).has("contest_id")) {
    watchSubmit(submitId);
  } else if (location.pathname === "/status") {
    void recording.ready.then(async (enabled) => {
      if (!enabled) return;
      const { pending } = await recording.request({ type: "boj-pending" });
      if (pending) watchResult(pending);
    });
  }
})();
