/**
 * NeetCode에서 제출이 정답으로 끝나는 순간을 알아냅니다.
 *
 * 이 파일만 페이지와 같은 세계(MAIN world)에서 돕니다. 나머지 콘텐츠 스크립트는
 * 격리된 세계에 있어 페이지의 통신에 손댈 수 없기 때문입니다.
 * 여기서는 오직 '제출 요청 하나를 엿보고 결과를 알린다'만 하고, 화면은 건드리지 않습니다.
 *
 * 왜 DOM이 아니라 요청을 보나:
 *   NeetCode 에디터는 Monaco입니다. Monaco는 화면에 보이는 줄만 DOM에 두기 때문에
 *   거기서 코드를 긁으면 잘립니다. 반면 제출 요청에는 코드 전문이 그대로 실립니다.
 *
 * 실제 제출로 확인한 계약 (2026-09-14, problems/duplicate-integer):
 *   제출 → POST /api/executeCodeFunctionHttp
 *          {"data":{"problemId":"duplicate-integer","rawCode":"...","lang":"python"}}
 *        ← {"data":{"status":{"description":"Accepted"},"test_case_count":34, ...}}
 *   실행 → POST /api/runCodeFunctionHttp  (testCases가 더 붙습니다)
 *
 *   주소가 아예 달라서 '실행'을 정답으로 착각할 일이 없습니다.
 *   정답 판정은 NeetCode 자신이 쓰는 것과 같은 식입니다 — 번들의
 *   `get displayAccepted(){return "Accepted"===this.displayResponse?.status?.description}`
 *   status.id는 보지 않습니다. 번호는 짐작하지 않고 문구를 봅니다.
 *
 * XMLHttpRequest와 fetch를 모두 봅니다. NeetCode는 Angular HttpClient를 쓰고
 * 그 기본값이 XHR이라, 실제로 제출이 나가는 길은 XHR입니다(라이브에서 확인).
 * fetch 쪽은 HttpClient가 withFetch()로 바뀌어도 카드가 계속 뜨게 하는 대비입니다.
 *
 * 격리된 영역에서 실제 제출 버튼 클릭을 확인한 뒤에만 이 요청을 읽습니다.
 */
(function () {
  // 설치하거나 새 버전으로 바꿀 때 background가 이미 열린 탭에 이 파일을 다시 넣습니다.
  // 페이지 쪽 세계는 하나뿐이라, 이미 감쌌으면 또 감싸지 않습니다. 겹쳐 감싸면 정답
  // 한 번에 알림이 여러 번 갑니다. 그래서 이 파일을 고치면 새로고침한 탭부터 적용됩니다.
  if (window.dojangIntercepting) return;
  window.dojangIntercepting = true;

  const SUBMIT_PATH = "/api/executeCodeFunctionHttp";

  function submitted(url, method, body) {
    try {
      if (!url || method?.toUpperCase() !== "POST" || typeof body !== "string") return null;
      const endpoint = new URL(url, window.location.href);
      if (endpoint.origin !== "https://neetcode.io" || endpoint.pathname !== SUBMIT_PATH) return null;
      const id = window.location.pathname.match(/^\/problems\/([a-z0-9][a-z0-9-]*)(?:\/|$)/)?.[1];
      const attemptId = id && window.dojangTakeSubmission(id);
      if (!attemptId) return null;
      const { problemId, rawCode, lang } = JSON.parse(body)?.data ?? {};
      if (problemId === id && typeof rawCode === "string" && rawCode.trim())
        return { attemptId, problemId, code: rawCode, language: lang ?? "" };
    } catch {
      // 페이지의 요청은 그대로 둡니다.
    }
    return null;
  }

  /** 보낸 코드와 받은 판정을 맞춰 보고, 정답일 때만 알립니다. */
  function announce(submission, received) {
    if (received?.data?.status?.description !== "Accepted") return;
    // 통과한 테스트 수는 커밋 메시지에 `34/34 통과`로 남습니다. 시간·메모리는 응답에 없습니다.
    const { test_case_count: total, correct_test_case_count: passed } =
      received.data;
    window.dispatchEvent(
      new CustomEvent("dojang:neetcode-accepted", {
        // 언어는 저장소에 올릴 파일 확장자만 정합니다.
        detail: {
          ...submission,
          grading: { passed, total },
        },
      }),
    );
  }

  /**
   * 응답을 읽는 방법이 responseType마다 다릅니다.
   * 'json'으로 받았을 때 responseText를 건드리면 예외가 납니다.
   * NeetCode는 지금 'text'로 받습니다.
   */
  function readResponse(request) {
    const type = request.responseType;
    if (type === "" || type === "text") return JSON.parse(request.responseText);
    if (type === "json") return request.response;
    return null;
  }

  const open = XMLHttpRequest.prototype.open;
  const send = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    // send에서 주소를 알 수 없어 여기서 들고 있습니다.
    this.dojangRequest = { url, method: String(method) };
    return open.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (body) {
    try {
      const submission = submitted(this.dojangRequest?.url, this.dojangRequest?.method, body);
      if (submission) {
        this.addEventListener("load", () => {
          try {
            if (this.status >= 200 && this.status < 300) announce(submission, readResponse(this));
          } catch {
            // 엿보다 실패해도 페이지는 그대로 돌아야 합니다. 카드가 안 뜰 뿐입니다.
          }
        });
      }
    } catch {
      // 위와 같습니다.
    }
    return send.call(this, body);
  };

  const originalFetch = window.fetch;

  window.fetch = async function (...args) {
    const [resource, options] = args;
    const url = typeof resource === "string" ? resource : resource?.url;
    const submission = submitted(url, options?.method ?? resource?.method ?? "GET", options?.body);
    const response = await originalFetch.apply(this, args);
    try {
      if (submission && response.ok) {
        // 응답은 페이지도 읽어야 하므로 사본을 씁니다.
        response
          .clone()
          .json()
          .then((received) => announce(submission, received))
          .catch(() => {});
      }
    } catch {
      // 위와 같습니다.
    }
    return response;
  };
})();
