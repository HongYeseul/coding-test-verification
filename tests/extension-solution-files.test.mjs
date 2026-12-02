import test from "node:test";
import assert from "node:assert/strict";

import { CONFIG } from "../extension/config.js";
import { gradingSummary, solutionFiles } from "../extension/solution-files.js";

/**
 * GitHub 저장소에 올릴 파일의 자리와 내용, 커밋 메시지를 봅니다.
 *
 * README에는 제목·플랫폼·난이도·링크·태그만 들어가는 것이 기본입니다. 문제 설명 같은 플랫폼
 * 콘텐츠는 올리지 않는다는 약속을 여기서 모양으로 붙잡아 둡니다.
 *
 * 단 하나의 예외가 프로그래머스 코딩테스트 연습 문제의 설명입니다. 프로그래머스가 공식 안내에서
 * 비상업·비영리 게시를 허용하고 출처 표기를 요구해서(2026-10-01 확인), 분류가 연습이고 별도
 * 저작권 표시가 없을 때만 출처 문구와 함께 싣습니다. 그 조건을 아래 끝의 테스트가 붙잡습니다.
 */
const PROGRAMMERS =
  "https://school.programmers.co.kr/learn/courses/30/lessons/42746";
const NEETCODE = "https://neetcode.io/problems/duplicate-integer";
const LEETCODE = "https://leetcode.com/problems/two-sum";

/** 커밋 본문 맨 끝 줄입니다. 저장소를 보는 사람에게 어느 서비스가 올렸는지 알립니다. */
const SIGNATURE = `Auto-committed by 도장 (${CONFIG.appUrl})`;

/** 프로그래머스 채점 표의 통과 칸 글자입니다. 백준허브가 읽는 것과 같은 칸입니다. */
const CELLS = [
  "통과 (0.02ms, 10.2MB)",
  "통과 (64.31ms, 88.1MB)",
  "통과 (12.50ms, 96.4MB)",
];

test("프로그래머스 풀이는 번호와 제목으로 된 폴더에 코드와 README를 한 벌로 둔다", () => {
  const solution = solutionFiles({
    problemUrl: PROGRAMMERS,
    title: "가장 큰 수",
    language: "python3",
    code: "def solution(numbers):\n    return ''",
    tags: "정렬",
    level: "2",
    grading: { cells: CELLS },
  });

  assert.equal(solution.folder, "프로그래머스/42746. 가장 큰 수");
  assert.deepEqual(solution.files, [
    {
      path: "프로그래머스/42746. 가장 큰 수/solution.py",
      // 끝 줄바꿈이 없으면 붙입니다.
      content: "def solution(numbers):\n    return ''\n",
    },
    {
      path: "프로그래머스/42746. 가장 큰 수/README.md",
      content: [
        "# 가장 큰 수",
        "",
        "- 플랫폼: 프로그래머스",
        "- 난이도: Lv.2",
        `- 문제: ${PROGRAMMERS}`,
        "- 태그: 정렬",
        "",
      ].join("\n"),
    },
  ]);
});

test("커밋 메시지 첫 줄에 플랫폼·난이도·제목·시간·메모리를, 본문에 링크·언어·통과 수·태그를 둔다", () => {
  const { message } = solutionFiles({
    problemUrl: PROGRAMMERS,
    title: "가장 큰 수",
    language: "python3",
    code: "x",
    tags: "정렬, 문자열",
    level: "2",
    grading: { cells: CELLS },
  });

  assert.equal(
    message,
    [
      // 시간과 메모리는 칸마다 따로 가장 큰 값입니다.
      "[프로그래머스 Lv.2] 가장 큰 수 · 64.31ms · 96.4MB",
      "",
      `- 문제: ${PROGRAMMERS}`,
      "- 언어: Python3",
      "- 채점: 테스트 3개 통과",
      "- 태그: 정렬, 문자열",
      "",
      SIGNATURE,
    ].join("\n"),
  );
});

test("채점 표가 없는 문제는 수치를 지어내지 않는다", () => {
  const { message } = solutionFiles({
    problemUrl: PROGRAMMERS,
    title: "조회수가 가장 많은 중고거래 게시판의 첨부파일 조회하기",
    language: "mysql",
    code: "SELECT 1",
    tags: "",
    level: "3",
    grading: { cells: [] },
  });

  assert.equal(
    message,
    [
      "[프로그래머스 Lv.3] 조회수가 가장 많은 중고거래 게시판의 첨부파일 조회하기",
      "",
      `- 문제: ${PROGRAMMERS}`,
      "- 언어: MySQL",
      "",
      SIGNATURE,
    ].join("\n"),
  );
});

test("NeetCode는 슬러그 폴더에 두고 통과한 테스트 수를 첫 줄에 적는다", () => {
  const solution = solutionFiles({
    problemUrl: NEETCODE,
    title: "Contains Duplicate",
    language: "python",
    code: "class Solution:\n    pass\n",
    tags: "",
    grading: { passed: 34, total: 34 },
  });

  assert.equal(solution.folder, "NeetCode/duplicate-integer");
  assert.deepEqual(
    solution.files.map((file) => file.path),
    ["NeetCode/duplicate-integer/solution.py", "NeetCode/duplicate-integer/README.md"],
  );
  assert.equal(
    solution.message,
    [
      "[NeetCode] Contains Duplicate · 34/34 통과",
      "",
      `- 문제: ${NEETCODE}`,
      "- 언어: Python",
      "- 채점: 테스트 34개 통과",
      "",
      SIGNATURE,
    ].join("\n"),
  );
  // 난이도와 태그가 없으면 줄도 없습니다.
  assert.doesNotMatch(solution.files[1].content, /난이도|태그/);
});

test("LeetCode는 슬러그 폴더에 두고 번호가 붙은 제목과 난이도·시간·메모리를 적는다", () => {
  // 2026-09-29 two-sum을 실제로 제출했을 때 카드로 넘어온 값입니다.
  const solution = solutionFiles({
    problemUrl: LEETCODE,
    title: "1. Two Sum",
    language: "cpp",
    code: "class Solution {};",
    tags: "해시",
    level: "Easy",
    grading: { passed: 65, total: 65, time: "4 ms", memory: "14.9 MB" },
  });

  // 번호는 화면에서 못 읽을 때가 있어 폴더에는 언제나 있는 슬러그만 씁니다.
  assert.equal(solution.folder, "LeetCode/two-sum");
  assert.deepEqual(solution.files, [
    { path: "LeetCode/two-sum/solution.cpp", content: "class Solution {};\n" },
    {
      path: "LeetCode/two-sum/README.md",
      content: [
        "# 1. Two Sum",
        "",
        "- 플랫폼: LeetCode",
        "- 난이도: Easy",
        `- 문제: ${LEETCODE}`,
        "- 태그: 해시",
        "",
      ].join("\n"),
    },
  ]);
  assert.equal(
    solution.message,
    [
      // 단위 앞 띄어쓰기는 프로그래머스와 같은 모양으로 붙입니다.
      "[LeetCode Easy] 1. Two Sum · 4ms · 14.9MB",
      "",
      `- 문제: ${LEETCODE}`,
      "- 언어: C++",
      "- 채점: 테스트 65개 통과",
      "- 태그: 해시",
      "",
      SIGNATURE,
    ].join("\n"),
  );
});

test("LeetCode 난이도는 Easy·Medium·Hard일 때만 적는다", () => {
  const subject = (level) =>
    solutionFiles({ problemUrl: LEETCODE, title: "t", code: "x", level }).message.split("\n")[0];

  assert.equal(subject("Medium"), "[LeetCode Medium] t");
  assert.equal(subject("Hard"), "[LeetCode Hard] t");
  assert.equal(subject("2"), "[LeetCode] t");
  assert.equal(subject(""), "[LeetCode] t");
  assert.equal(subject("Easy] 끼어들기 ["), "[LeetCode] t");
});

test("옛 가로채기처럼 언어도 채점도 없으면 그 줄을 빼고 확장자는 txt로 둔다", () => {
  const solution = solutionFiles({
    problemUrl: NEETCODE,
    title: "Contains Duplicate",
    code: "x",
  });

  assert.equal(
    solution.message,
    `[NeetCode] Contains Duplicate\n\n- 문제: ${NEETCODE}\n\n${SIGNATURE}`,
  );
  assert.equal(solution.files[0].path, "NeetCode/duplicate-integer/solution.txt");
});

test("커밋 본문 끝에 어느 서비스가 올렸는지 남기고 첫 줄에는 넣지 않는다", () => {
  const { message } = solutionFiles({
    problemUrl: LEETCODE,
    title: "1. Two Sum",
    language: "cpp",
    code: "x",
    level: "Easy",
  });
  const lines = message.split("\n");

  // 첫 줄은 GitHub 폴더 목록에 보이는 자리라 문제 이름이 먼저 읽혀야 합니다.
  assert.doesNotMatch(lines[0], /도장|Auto-committed/);
  assert.equal(lines.at(-1), SIGNATURE);
  assert.equal(lines.at(-2), "");
  assert.equal(SIGNATURE, "Auto-committed by 도장 (https://github.com/HongYeseul/coding-test-verification)");
});

test("파일 이름은 언어를 따르고, 모르는 언어는 코드를 잃지 않도록 txt로 둔다", () => {
  const file = (language) =>
    solutionFiles({ problemUrl: PROGRAMMERS, title: "", language, code: "x", tags: "" })
      .files[0].path.split("/")
      .pop();

  assert.equal(file("java"), "Solution.java");
  assert.equal(file("cpp"), "solution.cpp");
  assert.equal(file("javascript"), "solution.js");
  assert.equal(file("kotlin"), "solution.kt");
  assert.equal(file("mysql"), "solution.sql");
  assert.equal(file("Python3"), "solution.py");
  // LeetCode가 쓰는 언어 이름입니다.
  assert.equal(file("golang"), "solution.go");
  assert.equal(file("pythondata"), "solution.py");
  assert.equal(file("postgresql"), "solution.sql");
  assert.equal(file("bash"), "solution.sh");
  assert.equal(file("brainfuck"), "solution.txt");
  assert.equal(file(""), "solution.txt");
  assert.equal(file(undefined), "solution.txt");
});

test("프로그래머스 난이도는 숫자일 때만 적는다", () => {
  const subject = (level) =>
    solutionFiles({ problemUrl: PROGRAMMERS, title: "t", code: "x", level }).message.split("\n")[0];

  assert.equal(subject("0"), "[프로그래머스 Lv.0] t");
  assert.equal(subject(""), "[프로그래머스] t");
  assert.equal(subject(undefined), "[프로그래머스] t");
  assert.equal(subject("2] 끼어들기 ["), "[프로그래머스] t");
});

test("제목에서 경로로 쓸 수 없는 글자를 걷어 낸다", () => {
  const solution = solutionFiles({
    problemUrl: PROGRAMMERS,
    title: "[PCCP 기출문제] 1번 / 붕대 감기",
    language: "java",
    code: "class Solution {}",
    tags: "",
  });

  assert.equal(solution.folder, "프로그래머스/42746. [PCCP 기출문제] 1번 붕대 감기");
  // README 제목과 커밋 메시지는 원래 제목을 그대로 씁니다.
  assert.match(solution.message, /^\[프로그래머스\] \[PCCP 기출문제\] 1번 \/ 붕대 감기\n/);
  assert.match(solution.files[1].content, /^# \[PCCP 기출문제\] 1번 \/ 붕대 감기\n/);
});

test("제목이 없으면 번호만으로 폴더를 짓는다", () => {
  const solution = solutionFiles({
    problemUrl: PROGRAMMERS,
    title: "  ",
    language: "c",
    code: "int main() {}",
    tags: "",
  });

  assert.equal(solution.folder, "프로그래머스/42746");
  assert.match(solution.message, /^\[프로그래머스\] 42746\n/);
  assert.match(solution.files[1].content, /^# 42746\n/);
});

test("지원하지 않는 주소나 빈 코드는 올릴 자리를 정하지 않는다", () => {
  const base = { title: "t", language: "python3", code: "x", tags: "" };
  for (const problemUrl of [
    "https://www.acmicpc.net/contest/problem/1000",
    "https://leetcode.com/problems/two-sum/submissions/2156492751",
    "https://leetcode.com/problems/..%2F..%2Fetc",
    "https://school.programmers.co.kr/learn/courses/30/lessons/../../etc",
    "https://neetcode.io/problems/..%2F..%2Fetc",
    "https://neetcode.io/problems/duplicate-integer/question",
    "잘못된 주소",
    "",
  ]) {
    assert.equal(solutionFiles({ ...base, problemUrl }), null, problemUrl);
  }
  assert.equal(solutionFiles({ ...base, problemUrl: PROGRAMMERS, code: " \n" }), null);
});

test("백준 풀이와 원문을 같은 커밋에 올리고 채점 결과를 남긴다", () => {
  const problemUrl = "https://www.acmicpc.net/problem/1000";
  const solution = solutionFiles({
    problemUrl, title: "예제", language: "Java 11", code: "class Main {}", level: "1",
    grading: { accepted: true, time: "0 ms", memory: "1116 KB" },
    statement: { tag: "div", kids: [{ tag: "p", kids: ["문제 원문"] }] },
  });
  assert.deepEqual(solution.files.map(({ path }) => path), ["백준/1000/Main.java", "백준/1000/README.md"]);
  assert.match(solution.message, /^\[백준 Bronze V\] 1000\. 예제 · 0ms · 1116KB\n/);
  assert.ok(solution.files[1].content.includes(`문제 원문\n\n출처: 백준 온라인 저지, ${problemUrl}`));
});

test("설명을 넘기지 않으면 README에는 제목·플랫폼·난이도·링크·태그 말고는 아무것도 적지 않는다", () => {
  const readme = solutionFiles({
    problemUrl: PROGRAMMERS,
    title: "가장 큰 수",
    language: "python3",
    code: "x",
    tags: "정렬",
    level: "2",
    grading: { cells: CELLS },
  }).files[1].content;

  const lines = readme.split("\n").filter(Boolean);
  assert.deepEqual(
    lines.map((line) => line.split(":")[0]),
    ["# 가장 큰 수", "- 플랫폼", "- 난이도", "- 문제", "- 태그"],
  );
});

test("채점 요약은 칸마다 따로 가장 큰 시간과 메모리를 고르고 적힌 자릿수를 그대로 쓴다", () => {
  assert.deepEqual(gradingSummary({ cells: CELLS }), {
    passed: 3,
    total: null,
    time: "64.31ms",
    memory: "96.4MB",
  });
  // 수치가 없는 칸이 섞여도 통과 수는 셉니다.
  assert.deepEqual(gradingSummary({ cells: ["통과", "통과 (1.5ms, 3.0MB)"] }), {
    passed: 2,
    total: null,
    time: "1.5ms",
    memory: "3.0MB",
  });
  assert.deepEqual(gradingSummary({ passed: 34, total: 34 }), {
    passed: 34,
    total: 34,
    time: null,
    memory: null,
  });
  // LeetCode는 통과 수와 함께 띄어 쓴 시간·메모리를 넘깁니다.
  assert.deepEqual(
    gradingSummary({ passed: 65, total: 65, time: "4 ms", memory: "14.9 MB" }),
    { passed: 65, total: 65, time: "4ms", memory: "14.9MB" },
  );
  assert.deepEqual(
    gradingSummary({ passed: 5, total: 5, time: "N/A", memory: "" }),
    { passed: 5, total: 5, time: null, memory: null },
  );
  for (const nothing of [undefined, null, {}, { cells: [] }, { passed: 0, total: 3 }])
    assert.equal(gradingSummary(nothing), null, JSON.stringify(nothing));
});

/**
 * 프로그래머스 연습 문제 설명을 닮은 트리입니다. 실제 지문이 아니라 지어낸 글입니다 —
 * 남의 문제를 이 저장소에 옮겨 두지 않으려는 것입니다. 모양(h2·h5·code·sup·표)만 실제 화면과
 * 같습니다.
 */
const h = (tag, attrs, ...kids) => ({ tag, ...(attrs ? { attrs } : {}), kids });
const STATEMENT = h(
  "div",
  null,
  h("h2", null, "가장 큰 수"),
  h("p", null, "정수 배열 ", h("code", null, "numbers"), "가 주어집니다. 이어 붙여 가장 큰 수를 만드세요."),
  h("h5", null, "제한사항"),
  h("ul", null, h("li", null, "1 ≤ ", h("code", null, "n"), " ≤ 10", h("sup", null, "5"))),
  h("h5", null, "입출력 예"),
  h(
    "table",
    null,
    h("thead", null, h("tr", null, h("th", null, "numbers"), h("th", null, "return"))),
    h("tbody", null, h("tr", null, h("td", null, "[6, 10, 2]"), h("td", null, '"6210"'))),
  ),
);
const CREDIT =
  "출처: 프로그래머스 코딩 테스트 연습, https://school.programmers.co.kr/learn/challenges";
const PRACTICE = "코딩테스트 연습";

function programmers(extra = {}) {
  return solutionFiles({
    problemUrl: PROGRAMMERS,
    title: "가장 큰 수",
    language: "python3",
    code: "x",
    tags: "정렬",
    level: "2",
    grading: { cells: CELLS },
    ...extra,
  });
}

test("프로그래머스 연습 문제는 설명을 README에 싣고 맨 끝에 출처를 붙인다", () => {
  const readme = programmers({ statement: STATEMENT, catalog: PRACTICE }).files[1].content;

  assert.equal(
    readme,
    [
      "# 가장 큰 수",
      "",
      "- 플랫폼: 프로그래머스",
      "- 난이도: Lv.2",
      `- 문제: ${PROGRAMMERS}`,
      "- 태그: 정렬",
      "",
      "## 문제 설명",
      "",
      // 제목과 같은 첫 제목은 README 맨 위와 겹쳐 뺍니다.
      "정수 배열 `numbers`가 주어집니다. 이어 붙여 가장 큰 수를 만드세요.",
      "",
      "### 제한사항",
      "",
      "- 1 ≤ `n` ≤ 10<sup>5</sup>",
      "",
      "### 입출력 예",
      "",
      "| numbers | return |",
      "| --- | --- |",
      '| \\[6, 10, 2\\] | "6210" |',
      "",
      CREDIT,
      "",
    ].join("\n"),
  );
});

test("설명을 싣든 말든 커밋 메시지와 코드 파일은 같다", () => {
  const plain = programmers();
  const withStatement = programmers({ statement: STATEMENT, catalog: PRACTICE });

  assert.equal(withStatement.message, plain.message);
  assert.deepEqual(withStatement.files[0], plain.files[0]);
});

test("분류가 코딩테스트 연습이 아니면 설명을 싣지 않는다", () => {
  const plain = programmers().files[1].content;
  // 기업 과제관·선발관 문제는 어떤 경우에도 게시할 수 없습니다.
  for (const catalog of ["", undefined, "기업 과제관", "탑프로그래머스", "코딩테스트 연습 "])
    assert.equal(
      programmers({ statement: STATEMENT, catalog }).files[1].content,
      plain,
      String(catalog),
    );
});

test("별도 저작권 표시가 붙은 문제는 설명을 싣지 않는다", () => {
  const plain = programmers().files[1].content;
  for (const notice of [
    "Copyright ⓒ 2026 Example Corp. All rights reserved.",
    "이 문제의 저작권은 예시 회사에 있습니다.",
    "© 2026 Example",
  ]) {
    const marked = h("div", null, h("p", null, "문제를 푸세요."), h("p", null, notice));
    assert.equal(
      programmers({ statement: marked, catalog: PRACTICE }).files[1].content,
      plain,
      notice,
    );
  }
});

test("설명이 없거나 모양이 틀리거나 너무 길면 README는 그대로다", () => {
  const plain = programmers().files[1].content;
  const long = h("div", null, h("p", null, "가".repeat(30001)));
  for (const statement of [null, undefined, "문자열", {}, h("div", null), long])
    assert.equal(
      programmers({ statement, catalog: PRACTICE }).files[1].content,
      plain,
    );
});

test("NeetCode는 설명을 넘겨도 싣지 않는다", () => {
  // NeetCode 설명은 수집하지 않습니다.
  for (const problemUrl of [NEETCODE]) {
    const base = { problemUrl, title: "t", language: "python3", code: "x", tags: "" };
    assert.equal(
      solutionFiles({ ...base, statement: STATEMENT, catalog: PRACTICE }).files[1].content,
      solutionFiles(base).files[1].content,
      problemUrl,
    );
  }
});

test("LeetCode 본문은 예시·제한사항과 출처 링크를 README에 싣는다", () => {
  const base = { problemUrl: LEETCODE, title: "1. Two Sum", language: "cpp", code: "int x;" };
  const statement = h("div", null,
    h("p", null, "지어낸 문제 본문"),
    h("pre", null, "Input: value = 3\nOutput: 6"),
    h("ul", null, h("li", null, "1 ≤ n ≤ 10", h("sup", null, "5"))),
  );
  const plain = solutionFiles(base);
  const result = solutionFiles({ ...base, statement });
  assert.match(result.files[1].content, /## 문제 설명\n\n지어낸 문제 본문/);
  assert.match(result.files[1].content, /```\nInput: value = 3\nOutput: 6\n```/);
  assert.match(result.files[1].content, /10<sup>5<\/sup>/);
  assert.ok(result.files[1].content.endsWith(`출처: LeetCode, ${LEETCODE}\n`));
  assert.equal(result.message, plain.message);
  assert.deepEqual(result.files[0], plain.files[0]);
});

test("LeetCode 본문이 없거나 너무 길면 풀이와 기본 README만 올린다", () => {
  const base = { problemUrl: LEETCODE, title: "t", code: "x" };
  const plain = solutionFiles(base);
  for (const statement of [null, {}, h("div", null, "x".repeat(30001))])
    assert.deepEqual(solutionFiles({ ...base, statement }), plain);
});
