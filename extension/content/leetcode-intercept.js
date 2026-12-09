/**
 * LeetCode에서 제출이 정답으로 끝나는 순간을 알아냅니다.
 *
 * NeetCode와 같은 방식입니다. 이 파일만 페이지와 같은 세계(MAIN world)에서 돌고, 페이지가
 * 이미 주고받는 제출 요청과 채점 응답을 엿볼 뿐 화면은 건드리지 않습니다.
 * LeetCode에 따로 요청을 보내지 않습니다 — 문제를 더 불러오지도, 제출 기록을 조회하지도
 * 않습니다. 사용자가 누른 제출 한 건이 오가는 것을 볼 뿐입니다.
 *
 * 왜 DOM이 아니라 요청을 보나:
 *   에디터가 Monaco라 DOM에는 화면에 보이는 줄만 있습니다. 제출 요청에는 코드 전문이 실립니다.
 *
 * 실제 제출로 확인한 계약 (2026-09-29, problems/two-sum):
 *   제출 → POST /problems/two-sum/submit/  {"lang":"cpp","question_id":"1","typed_code":"..."}
 *        ← {"submission_id": 2156492751}
 *   채점 → GET /submissions/detail/2156492751/v2/check/  (끝날 때까지 여러 번 묻습니다)
 *        ← {"state":"PENDING"} → {"state":"STARTED"} →
 *          {"state":"SUCCESS","status_msg":"Accepted","total_correct":65,"total_testcases":65,
 *           "status_runtime":"4 ms","status_memory":"14.9 MB", ...}
 *   실행 → POST /problems/two-sum/interpret_solution/ ← {"interpret_id":"runcode_..."}
 *          GET /submissions/detail/runcode_.../check/  (v2가 없습니다)
 *   세 요청 모두 fetch로 나갑니다. NeetCode처럼 XHR로 바뀔 때를 대비해 둘 다 봅니다.
 *
 *   실행(Run) 결과도 state가 SUCCESS, status_msg가 "Accepted"로 옵니다. 그래서 채점 응답만
 *   보고 판단하지 않고, 제출 응답이 돌려준 번호의 채점만 봅니다. 실행 번호는 runcode_로
 *   시작해 모양부터 다릅니다. 채점 주소는 v2가 붙은 것과 안 붙은 것을 모두 받습니다.
 *
 *   오답이면 같은 응답에 틀린 테스트의 입력과 기대 출력(last_testcase·expected_output)이
 *   실립니다. 플랫폼의 테스트 데이터라 꺼내지 않습니다. 정답일 때 통과 수·시간·메모리만 씁니다.
 *
 *   대회 문제는 /contest/ 아래에서 제출되어 여기 걸리지 않습니다. 대회 중에는 풀이를 공개하면
 *   안 되니 일부러 넓히지 않습니다.
 *
 * 이 이벤트는 페이지도 흉내 낼 수 있습니다. 토큰과 GitHub 요청은 isolated world를 거쳐
 * background에서 처리하고, 페이지 쪽에는 제출한 코드와 채점 결과만 전달합니다.
 */
(function () {
  // 설치하거나 새 버전으로 바꿀 때 background가 이미 열린 탭에 이 파일을 다시 넣습니다.
  // 페이지 쪽 세계는 하나뿐이라, 이미 감쌌으면 또 감싸지 않습니다.
  if (window.dojangLeetcodeIntercepting) return;
  window.dojangLeetcodeIntercepting = true;

  const SUBMIT = /^\/problems\/([a-z0-9][a-z0-9-]*)\/submit\/?$/;
  const CHECK = /^\/submissions\/detail\/(\d+)\/(?:v2\/)?check\/?$/;

  // 제출 번호 → 그때 보낸 코드. 채점이 끝나면 지웁니다.
  const pending = new Map();
  const submitting = new Set();

  function requestToWatch(url, method) {
    try {
      if (!url) return null;
      const target = new URL(url, window.location.href);
      if (target.origin !== "https://leetcode.com") return null;
      if (method.toUpperCase() === "POST") {
        const slug = target.pathname.match(SUBMIT)?.[1];
        if (!slug) return null;
        const attemptId = window.dojangTakeSubmission(slug);
        if (!attemptId) {
          console.debug("[도장] 제출 요청에 연결된 입력이 없습니다");
          return null;
        }
        console.debug("[도장] 제출 요청 연결");
        return { slug, attemptId };
      }
      if (method.toUpperCase() === "GET") {
        const id = target.pathname.match(CHECK)?.[1];
        const sent = pending.get(id);
        if (sent && Date.now() < sent.expires) return { id, waiting: [] };
        pending.delete(id);
        if (id && submitting.size) return { id, waiting: [...submitting] };
      }
    } catch {
      // 페이지의 요청은 그대로 둡니다.
    }
    return null;
  }

  /** 제출 응답이 오면 번호와 보낸 코드를 짝지어 둡니다. */
  function onSubmitted({ slug, attemptId }, sentBody, received) {
    const id = received?.submission_id;
    if (!/^\d+$/.test(String(id))) return;
    const { lang, typed_code: code } = JSON.parse(sentBody) ?? {};
    if (typeof code !== "string" || !code.trim()) return;
    for (const [number, sent] of pending) {
      if (Date.now() >= sent.expires) pending.delete(number);
    }
    pending.set(String(id), {
      slug,
      attemptId,
      code,
      expires: Date.now() + 5 * 60_000,
      language: typeof lang === "string" ? lang : "",
    });
    console.debug("[도장] 제출 응답 확인");
  }

  /** 채점이 끝난 응답만 봅니다. 정답일 때만 알리고, 끝났으면 짝은 버립니다. */
  function onChecked(id, received) {
    const sent = pending.get(id);
    // 채점 중에는 state가 PENDING·STARTED로 옵니다.
    if (!sent || received?.state !== "SUCCESS") return;
    pending.delete(id);
    const accepted = received.status_msg === "Accepted";
    console.debug("[도장] 채점 완료", accepted ? "정답" : "정답 아님");
    if (!accepted) return;
    window.dispatchEvent(
      new CustomEvent("dojang:leetcode-accepted", {
        detail: {
          slug: sent.slug,
          attemptId: sent.attemptId,
          code: sent.code,
          // 언어는 저장소에 올릴 파일 확장자만 정합니다.
          language: sent.language,
          // 커밋 메시지의 시간·메모리·통과 수가 됩니다.
          grading: {
            passed: received.total_correct,
            total: received.total_testcases,
            time: received.status_runtime,
            memory: received.status_memory,
          },
        },
      }),
    );
  }

  function trackSubmission(request) {
    if (!request?.slug) return null;
    let finish;
    const submitted = new Promise((resolve) => { finish = resolve; });
    submitting.add(submitted);
    return () => {
      submitting.delete(submitted);
      finish();
    };
  }

  async function observe(request, sentBody, read) {
    if (request.id) {
      // 사이트가 제출 응답을 읽고 먼저 채점을 요청할 수 있습니다.
      if (request.waiting.length) await Promise.all(request.waiting);
      if (pending.has(request.id)) onChecked(request.id, await read());
    } else if (typeof sentBody === "string") {
      onSubmitted(request, sentBody, await read());
    }
  }

  /** 응답을 읽는 방법이 responseType마다 다릅니다. 'json'일 때 responseText를 건드리면 예외가 납니다. */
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
    this.dojangRequest = { url: String(url), method: String(method) };
    return open.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (body) {
    const watched = requestToWatch(this.dojangRequest?.url, this.dojangRequest?.method);
    const finish = trackSubmission(watched);
    try {
      if (watched) {
        this.addEventListener("load", () => {
          if (this.status >= 200 && this.status < 300)
            void observe(watched, body, () => readResponse(this)).catch(() => {}).finally(() => finish?.());
          else finish?.();
        }, { once: true });
        if (finish) {
          for (const event of ["abort", "error", "timeout"]) this.addEventListener(event, finish, { once: true });
        }
      }
      return send.call(this, body);
    } catch (error) {
      finish?.();
      throw error;
    }
  };

  const originalFetch = window.fetch;

  window.fetch = async function (...args) {
    const [resource, options] = args;
    const url = typeof resource === "string" ? resource : resource?.url;
    const watched = requestToWatch(url, options?.method ?? resource?.method ?? "GET");
    const finish = trackSubmission(watched);
    let response;
    try {
      response = await originalFetch.apply(this, args);
      if (watched && response.ok) {
        const sent = typeof options?.body === "string" ? options.body : null;
        const copy = response.clone();
        void observe(watched, sent, () => copy.json()).catch(() => {}).finally(() => finish?.());
      } else {
        finish?.();
      }
    } catch (error) {
      finish?.();
      if (!response) throw error;
    }
    return response;
  };
})();
