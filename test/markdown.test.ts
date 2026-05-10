import test from "node:test";
import assert from "node:assert/strict";
import { parseFrontmatter, extractKeywords, hasExtractedFileText } from "../src/markdown.ts";
import { sanitizeMarkdownPathContent } from "../src/sanitize-paths.ts";
import { toHumanSourceUrl } from "../src/source-links.ts";

test("front matter를 단순 YAML 형태로 파싱한다", () => {
  const parsed = parseFrontmatter(`---
title: "인장관리 업무"
plan_year: "2024"
attachment_count: 1
original_file_retained: false
---
# 본문`);

  assert.equal(parsed["title"], "인장관리 업무");
  assert.equal(parsed["plan_year"], "2024");
  assert.equal(parsed["attachment_count"], 1);
  assert.equal(parsed["original_file_retained"], false);
});

test("검색용 키워드를 중복 없이 추출한다", () => {
  const keywords = extractKeywords({
    id: "1",
    title: "인장관리 업무 및 인장관리 규정",
    institution: "한국방송광고진흥공사",
    year: "2024",
    source: "공공감사포털",
    auditType: "특정감사",
    auditField: "특정감사",
    disposition: "주의",
    issueTitle: "인장관리 업무에 관한 사항",
    sourceUrl: "",
    githubUrl: "",
    markdownPath: "",
    relativePath: "",
    fileName: "인장관리.hwpx",
    hasFileText: true,
    localDeepSearchGuide: "",
    auditStartDate: "",
    auditEndDate: "",
    registeredDate: "",
  });

  assert.ok(keywords.includes("인장관리"));
  assert.ok(keywords.includes("한국방송광고진흥공사"));
});

test("Raw Markdown의 로컬 절대경로를 공유 가능한 상대경로로 정리한다", () => {
  const privatePath = "/Volumes" + "/P31 2TB/타사 감사사례/crawl_runs_file_md/기관/files/a.pdf";
  const sanitized = sanitizeMarkdownPathContent(`---
local_file: "${privatePath}"
---
- 로컬 파일: \`${privatePath}\`
`);

  assert.match(sanitized, /local_file: "crawl_runs_file_md\/기관\/files\/a\.pdf"/);
  assert.match(sanitized, /- 로컬 파일: `crawl_runs_file_md\/기관\/files\/a\.pdf`/);
  assert.doesNotMatch(sanitized, /\/Volumes\/P31/);
});

test("공공감사포털 상세 API 링크를 사람이 보는 웹 상세 링크로 변환한다", () => {
  const sourceUrl = toHumanSourceUrl("https://pap.go.kr/api/fdadPlanRslt/11f02ca6-e49e-05fe-a50d-bfee457058fb");

  assert.equal(
    sourceUrl,
    "https://www.pap.go.kr/selfAudit/resultPublicDetail/?fdadPlanUuid=11f02ca6-e49e-05fe-a50d-bfee457058fb",
  );
});

test("감사원 상세 API 링크를 사람이 보는 웹 상세 링크로 변환한다", () => {
  const sourceUrl = toHumanSourceUrl("https://www.bai.go.kr/api/bak/dar/AWUBAKDAR001E/2470");

  assert.equal(sourceUrl, "https://www.bai.go.kr/bai/result/branch/detail/?srno=2470");
});

test("텍스트 추출 결과가 없는 Raw Markdown을 검색 제외 대상으로 판정한다", () => {
  const markdown = `# 테스트

## 파일 전문

\`\`\`text
[텍스트 추출 결과 없음]
\`\`\`
`;

  assert.equal(hasExtractedFileText(markdown), false);
});

test("파일 전문이 있는 Raw Markdown을 검색 대상으로 판정한다", () => {
  const markdown = `# 테스트

## 파일 전문

\`\`\`text
개인정보보호 관리가 미흡하다.
\`\`\`
`;

  assert.equal(hasExtractedFileText(markdown), true);
});
