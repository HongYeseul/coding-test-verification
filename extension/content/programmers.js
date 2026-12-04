/**
 * 프로그래머스 채점 결과를 지켜보다가, 정답이면 카드를 띄웁니다.
 * 카드는 content/card.js가 그립니다. 여기는 정답을 알아내는 일만 합니다.
 *
 * 읽는 것은 여섯 가지뿐입니다.
 *   1) 채점 결과 모달의 제목 — 카드를 띄울지 정하는 데만 쓰고 서버로 보내지 않습니다.
 *   2) 사용자가 제출한 코드 — 사용자 본인의 저작물입니다.
 *   3) 그 코드의 언어 값 — GitHub 저장소에 올릴 파일 확장자를 정하는 데만 씁니다.
 *   4) 채점 결과 표의 통과 칸 — 커밋 메시지의 시간·메모리·통과 수가 됩니다.
 *   5) 문제의 식별 정보 — 제목과 난이도. 난이도는 커밋 메시지와 README에만 씁니다.
 *   6) 문제 설명 — 분류가 '코딩테스트 연습'일 때만 읽습니다. 프로그래머스가 공식 안내에서
 *      비상업·비영리 게시를 허용한 범위라서입니다(조건은 solution-files.js 머리말). 서버로는
 *      가지 않고 사용자 저장소의 README에만 쓰입니다. 테스트케이스와 모범답안은 읽지 않습니다.
 *
 * 실제 DOM에서 확인한 사실 (2026-09-13, lessons/42576):
 *   - 결과 모달은 `#modal-dialog.modal.fade.show` 안의 `h4.modal-title`이다.
 *   - 모달을 닫아도 문구는 DOM에 남고 `show` 클래스만 빠진다.
 *     그래서 문구만 보면 첫 정답 이후 계속 뜬다. 보이는 동안만 인정해야 한다.
 *   - `textarea#code`는 타이핑 중에는 CodeMirror와 어긋나지만,
 *     제출할 때 동기화된다. 우리가 읽는 시점은 언제나 제출 직후라 안전하다.
 *
 * 언어는 2026-09-24에 같은 문제에서 확인했습니다. 에디터 탭 `a.btn-tab.active`와
 * 문제 영역 `.lesson-algorithm-main-section`에 `data-language="python3"`처럼 붙고,
 * 언어를 바꾸면 페이지가 `?language=`를 달고 다시 열립니다. 기본 언어로 풀면
 * 주소에는 없어서 주소는 뒷받침으로만 씁니다.
 *
 * 문제 설명은 `div.guide-section-description > div.markdown`에 있고(2026-10-01, lessons/42576·
 * 42889), 로그인하지 않아도 열립니다. 쓰는 태그는 h2·h5·p·ul·li·code·table(thead 있음)·br·img
 * 정도입니다. 분류는 `ol.breadcrumb`의 첫 칸이고 연습 문제는 `코딩테스트 연습`입니다.
 *
 * 난이도는 문제 영역 `.lesson-content`의 `data-challenge-level`에 숫자로 붙어 있습니다
 * (2026-09-27, lessons/42746에서 `2`). 채점 결과는 `td.result.passed` 칸마다
 * `통과 (0.02ms, 10.2MB)`처럼 적힙니다. 둘 다 백준허브가 읽는 자리와 같습니다. 시간과
 * 메모리를 어떻게 줄일지는 `solution-files.js`가 정하고, 여기서는 칸의 글자만 넘깁니다.
 */
(function () {
  const POLL_MS = 1000;
  const PASS_WORDS = ["정답입니다"];
  const FAIL_WORDS = ["실패", "오답", "런타임 에러", "시간 초과"];
  let attempt = null;
  const recording = window.dojangRecording;

  // 같은 탭에 이 파일이 두 번 들어올 수 있습니다. 설치하는 순간 막 열리던 탭에는
  // 크롬이 넣은 것과 background가 넣은 것이 함께 돕니다. 늦게 온 쪽만 남깁니다.
  const owner = {};
  window.dojangProgrammers = owner;
  recording.watchSubmit((target) => {
    if (window.dojangProgrammers !== owner || visibleModal()) return;
    attempt = { target, recordKey: crypto.randomUUID(), sentAt: Date.now() };
  });

  /**
   * 지금 화면에 떠 있는 결과 모달만 돌려줍니다.
   * offsetParent로 판단하면 안 됩니다. 부트스트랩 모달은 position:fixed라
   * 보이는 중에도 offsetParent가 항상 null입니다.
   */
  function visibleModal() {
    for (const modal of document.querySelectorAll("#modal-dialog, .modal")) {
      if (!modal.classList.contains("show")) continue;
      if (getComputedStyle(modal).display === "none") continue;
      return modal;
    }
    return null;
  }

  function verdict(modal) {
    const title = modal.querySelector(".modal-title, .modal-header h4, h4");
    const text = title?.textContent?.trim() ?? "";
    if (FAIL_WORDS.some((word) => text.includes(word))) return "failed";
    return PASS_WORDS.some((word) => text.includes(word)) ? "accepted" : null;
  }

  /** 제출 직후라 CodeMirror와 같은 값입니다. */
  function submittedCode() {
    const textarea = document.querySelector(
      "textarea#code, textarea[name='code']",
    );
    return textarea?.value?.trim() ? textarea.value : "";
  }

  /** 제출한 코드의 언어입니다. 파일 확장자만 정하므로 모르면 빈 값으로 둡니다. */
  function submittedLanguage() {
    const tagged = document.querySelector(
      "a.btn-tab.active[data-language], .lesson-algorithm-main-section[data-language]",
    );
    return (
      tagged?.dataset.language ||
      new URLSearchParams(window.location.search).get("language") ||
      ""
    );
  }

  /** 문제의 난이도입니다. 숫자가 아니면 빈 값으로 둡니다. */
  function problemLevel() {
    const level = document.querySelector(".lesson-content")?.dataset
      .challengeLevel;
    return /^\d{1,2}$/.test(level ?? "") ? level : "";
  }

  /** 채점 결과 표에서 통과한 칸의 글자입니다. SQL처럼 표가 없는 문제는 빈 목록입니다. */
  function passedCells() {
    return [...document.querySelectorAll("td.result.passed")]
      .map((cell) => cell.textContent.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .slice(0, 200);
  }

  function problemTitle() {
    const heading = document.querySelector(".algorithm-title, .challenge-title");
    return heading?.textContent?.trim().slice(0, 160) ?? "";
  }

  /**
   * 문제가 놓인 분류입니다. 머리 경로(`코딩테스트 연습 > 해시 > …`)의 첫 칸이고, 문제 설명을
   * 읽어도 되는지 가리는 데 씁니다. 기업 과제관·선발관 문제는 이 값이 달라 읽지 않습니다.
   */
  function problemCatalog() {
    const first = document.querySelector("ol.breadcrumb li");
    return first?.textContent?.replace(/\s+/g, " ").trim().slice(0, 40) ?? "";
  }

  /**
   * 문제 설명을 트리로 뜹니다. 같은 제출을 1초마다 다시 보게 되므로 코드가 바뀔 때만 새로
   * 읽고, 정답이 뜬 순간의 화면을 그대로 들고 있습니다 — 카드를 누르기 전에 다른 문제로
   * 넘어가도 이 문제의 설명이 올라갑니다.
   */
  let statementCache = { key: "", value: { catalog: "", statement: null } };
  function problemStatement(key) {
    if (statementCache.key !== key) {
      let value = { catalog: "", statement: null };
      try {
        const catalog = problemCatalog();
        const area =
          catalog === "코딩테스트 연습"
            ? document.querySelector(
                "div.guide-section-description > div.markdown",
              )
            : null;
        value = {
          catalog,
          statement: area ? window.dojangStatementTree(area) : null,
        };
      } catch {
        // 설명을 못 읽어도 풀이 코드는 올라가야 합니다. README에 설명만 빠집니다. 같은 제출을
        // 1초마다 다시 보므로 실패도 담아 두어 같은 실패를 되풀이하지 않습니다.
      }
      statementCache = { key, value };
    }
    return statementCache.value;
  }

  /** 저장 형식에 맞춰 쿼리와 끝 슬래시를 지웁니다. */
  function problemUrl() {
    const host = window.location.hostname.replace(/^www\./, "");
    return `https://${host}${window.location.pathname.replace(/\/+$/, "")}`;
  }

  const timer = setInterval(async () => {
    // 확장이 바뀌어 끊겼거나 새로 들어온 쪽이 뒤를 이었으면 물러납니다.
    // 떠 있던 카드는 물러나는 쪽에 묶여 있으니 치웁니다. 뒤를 이은 쪽이 다시 띄웁니다.
    if (window.dojangProgrammers !== owner || !window.dojangConnected()) {
      clearInterval(timer);
      if (!window.dojangCardShowingResult()) window.dojangCardRemove();
      return;
    }
    if (!recording.enabled() || !attempt || Date.now() - attempt.sentAt > 5 * 60_000) {
      attempt = null;
      return;
    }
    const modal = visibleModal();
    if (!modal) {
      // 모달이 닫히면 카드도 함께 치웁니다. 결과를 보여주는 중이면 그대로 둡니다.
      if (!window.dojangCardShowingResult()) window.dojangCardRemove();
      return;
    }
    const outcome = verdict(modal);
    if (!outcome) return;
    const result = attempt;
    attempt = null;
    if (outcome !== "accepted") return;
    const code = submittedCode();
    if (!code) return;
    const url = problemUrl();
    const language = submittedLanguage();
    const target = await result.target;
    if (!target || !recording.enabled()) return;
    const { catalog, statement } = target.destination === "proof" ? {} : problemStatement(`${url}\n${code}`);
    window.dojangCard({
      title: problemTitle(),
      code,
      problemUrl: url,
      language,
      level: problemLevel(),
      grading: { cells: passedCells() },
      catalog,
      statement,
      recordKey: result.recordKey,
      target,
    });
  }, POLL_MS);
})();
