import test from "node:test";
import assert from "node:assert/strict";
import { formatResults, tokenizeSearchQuery } from "../src/search.ts";
import type { AuditRecord, SearchResult } from "../src/types.ts";

test("붙여 쓴 IT 감사사례 검색어를 검색 가능한 키워드로 확장한다", () => {
  const tokens = tokenizeSearchQuery("IT감사사례");

  assert.ok(tokens.includes("IT"));
});

test("붙여 쓴 정보보안 감사사례 검색어를 검색 가능한 키워드로 확장한다", () => {
  const tokens = tokenizeSearchQuery("정보보안감사사례");

  assert.ok(tokens.includes("정보보안"));
});

test("검색 결과의 원본 Markdown 경로를 사람이 읽기 쉬운 폴더와 파일로 표시한다", () => {
  const output = formatResults([searchResult({
    markdownPath: "00_Raw/MD_건별_신규크롤링/제주국제자유도시개발센터/2020_개인정보.pdf.md",
  })]);

  assert.match(output, /원본 Markdown 폴더: 00_Raw\/MD_건별_신규크롤링\/제주국제자유도시개발센터/);
  assert.match(output, /원본 Markdown 파일: 2020_개인정보\.pdf\.md/);
});

test("검색 결과에 본문 미리보기가 있으면 함께 표시한다", () => {
  const output = formatResults([searchResult({
    snippets: ["개인정보보호법 관련 내부규정을 합리적으로 제정하여 운영하여야 한다."],
  })]);

  assert.match(output, /본문 미리보기:/);
  assert.match(output, /개인정보보호법 관련 내부규정/);
});

test("검색 결과에 관련 Wiki가 있으면 함께 표시한다", () => {
  const output = formatResults([searchResult({
    relatedWiki: [{
      id: "concept:개인정보_보호",
      title: "개인정보 보호",
      type: "concept",
      wikiPath: "10_Wiki/개념/개인정보_보호.md",
      score: 10,
    }],
  })]);

  assert.match(output, /관련 Wiki: 10_Wiki\/개념\/개인정보_보호\.md/);
});

test("검색 결과에는 내부 점수와 GitHub 백업 링크를 표시하지 않는다", () => {
  const output = formatResults([searchResult({
    githubUrl: "https://github.com/owner/repo/blob/main/00_Raw/test.md",
  })]);

  assert.doesNotMatch(output, /점수:/);
  assert.doesNotMatch(output, /GitHub/);
  assert.doesNotMatch(output, /github\.com/);
});

function searchResult(overrides: Partial<AuditRecord> & Pick<Partial<SearchResult>, "snippets" | "relatedWiki"> = {}): SearchResult {
  return {
    record: {
      id: "id",
      title: "개인정보보호법 관련 규정 미비",
      institution: "제주국제자유도시개발센터",
      year: "2020",
      source: "공공감사포털",
      auditType: "종합감사",
      auditField: "종합감사",
      disposition: "개선요구",
      issueTitle: "개인정보보호법 관련 규정 미비",
      keywords: ["개인정보보호법"],
      sourceUrl: "https://www.pap.go.kr/selfAudit/resultPublicDetail/?fdadPlanUuid=test",
      githubUrl: "",
      markdownPath: "00_Raw/MD_건별_신규크롤링/기관/파일.md",
      relativePath: "",
      fileName: "파일.md",
      hasFileText: true,
      localDeepSearchGuide: "",
      auditStartDate: "",
      auditEndDate: "",
      registeredDate: "",
      ...overrides,
    },
    score: 10,
    matchedFields: ["제목"],
    snippets: overrides.snippets ?? [],
    relatedWiki: overrides.relatedWiki ?? [],
  };
}
