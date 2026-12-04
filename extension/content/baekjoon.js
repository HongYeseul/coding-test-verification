/** 백준이 열어 준 제출 양식과 내 제출 화면에서 같은 제출을 확인합니다. */
(function () {
  if (window.dojangBaekjoonWatching) return;
  window.dojangBaekjoonWatching = true;

  const PROBLEM_KEY = "dojang.baekjoon.problem";
  const PENDING_KEY = "dojang.baekjoon.pending";
  const SUBMIT_TIMEOUT = 2 * 60_000;
  const MAX_WAIT = 20 * 60_000;

  const read = (key) => JSON.parse(sessionStorage.getItem(key));
  const save = (key, value) => sessionStorage.setItem(key, JSON.stringify(value));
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
    save(PROBLEM_KEY, { id, title, statement: parts.length ? { tag: "div", kids: parts } : null });
  }

  function watchSubmit(id) {
    const form = document.getElementById("submit_form");
    if (!form || form.action !== location.origin + location.pathname || form.method !== "post") return;

    let clickedAt = null;
    form.addEventListener("click", (event) => {
      if (!event.isTrusted || !event.target.closest("#submit_button")) return;
      // 백준은 제출 버튼을 누른 뒤 보안 확인을 마치고 양식을 전송할 수 있습니다.
      clickedAt = Date.now();
    }, true);
    form.addEventListener("formdata", (event) => {
      const click = clickedAt;
      clickedAt = null;
      if (click === null || Date.now() - click > SUBMIT_TIMEOUT) return;
      const code = event.formData.get("source");
      const language = text(form.querySelector("#language option:checked"));
      const user = profile();
      if (typeof code !== "string" || !code.trim() || !language || !user) return;

      // CodeMirror가 양식에 반영한 제출 코드만 보관합니다. 상태 화면까지 같은 탭에서 이어집니다.
      try {
        const problem = read(PROBLEM_KEY);
        save(PENDING_KEY, {
          id, user, code, language, sentAt: Date.now(), recordKey: crypto.randomUUID(),
          problem: problem?.id === id ? problem : null,
        });
      } catch {
        // 저장 공간을 쓸 수 없더라도 백준 제출은 진행됩니다.
      }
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

    function finish() {
      observer.disconnect();
      clearTimeout(timeout);
      if (read(PENDING_KEY)?.recordKey === pending.recordKey) sessionStorage.removeItem(PENDING_KEY);
    }

    function check() {
      if (!window.dojangConnected() || read(PENDING_KEY)?.recordKey !== pending.recordKey) return finish();
      if (!solutionId) {
        const rows = [...table.querySelectorAll("tbody tr[id^='solution-']")].filter(matches);
        if (rows.length !== 1) return;
        solutionId = rows[0].id;
        save(PENDING_KEY, { ...pending, solutionId });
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
      });
    }

    observer.observe(table, { attributes: true, childList: true, subtree: true });
    check();
  }

  const problemId = location.pathname.match(/^\/problem\/(\d+)\/?$/)?.[1];
  const submitId = location.pathname.match(/^\/submit\/(\d+)\/?$/)?.[1];
  try {
    if (problemId) rememberProblem(problemId);
    else if (submitId && !new URLSearchParams(location.search).has("contest_id")) watchSubmit(submitId);
    else if (location.pathname === "/status") {
      const pending = read(PENDING_KEY);
      if (pending && Date.now() - pending.sentAt < MAX_WAIT) watchResult(pending);
      else sessionStorage.removeItem(PENDING_KEY);
    }
  } catch {
    // 페이지 저장소가 차단되면 백준 동작만 그대로 이어집니다.
  }
})();
