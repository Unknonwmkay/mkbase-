import test from "node:test";
import assert from "node:assert/strict";
import { buildExpandedWikiIndex, buildWikiIndex, rankWikiNodes } from "../src/wiki.ts";
import type { AuditRecord, SearchIndex } from "../src/types.ts";

test("Wiki 컴파일은 동의어 기반 검색 노드를 생성한다", () => {
  const index = buildWikiIndex(searchIndex([
    auditRecord({
      id: "case-1",
      title: "직인 관리실태 점검",
      issueTitle: "인장관리 대장 관리 미흡",
      keywords: ["직인", "인장관리", "대장"],
    }),
  ]));

  const concept = index.nodes.find((node) => node.title === "인장관리");

  assert.ok(concept);
  assert.equal(concept.evidenceCount, 1);
  assert.ok(concept.aliases.includes("직인"));
});

test("Wiki 노드 랭킹은 검색어와 동의어를 함께 반영한다", () => {
  const index = buildWikiIndex(searchIndex([
    auditRecord({
      id: "case-1",
      title: "업무추진비 집행실태",
      issueTitle: "법인카드 사적사용 증빙 미흡",
      keywords: ["법인카드", "업무추진비", "증빙"],
    }),
  ]));

  const hits = rankWikiNodes(index, ["업무추진비 사적사용"], 5);

  assert.equal(hits[0]?.title, "법인카드 사적사용");
});

test("Wiki 확장은 누락 사례를 확장 업무영역 노드로 연결한다", () => {
  const records = Array.from({ length: 3 }, (_, index) => auditRecord({
    id: `case-${index}`,
    title: "민원처리 관리 실태",
    issueTitle: "민원처리 절차 관리 필요",
    keywords: ["민원처리", "고객응대", "절차"],
  }));

  const result = buildExpandedWikiIndex(searchIndex(records), {
    minKeywordCount: 2,
    maxGeneratedDefinitions: 20,
  });
  const node = result.wikiIndex.nodes.find((candidate) => candidate.title === "민원 고객");

  assert.ok(node);
  assert.equal(node.evidenceCount, 3);
  assert.equal(result.expandedSemanticMissing, 0);
});

function searchIndex(records: readonly AuditRecord[]): SearchIndex {
  return {
    generatedAt: "2026-05-11T00:00:00.000Z",
    sourceRoot: "00_Raw/MD_건별_신규크롤링",
    recordCount: records.length,
    records,
  };
}

function auditRecord(overrides: Partial<AuditRecord>): AuditRecord {
  return {
    id: "case",
    title: "감사사례",
    institution: "테스트기관",
    year: "2025",
    source: "공공감사포털",
    auditType: "종합감사",
    auditField: "종합감사",
    disposition: "주의",
    issueTitle: "지적사항",
    keywords: [],
    sourceUrl: "https://www.pap.go.kr/selfAudit/resultPublicDetail/?fdadPlanUuid=test",
    githubUrl: "",
    markdownPath: "00_Raw/MD_건별_신규크롤링/테스트기관/감사사례.md",
    relativePath: "테스트기관/감사사례.md",
    fileName: "감사사례.md",
    hasFileText: true,
    localDeepSearchGuide: "",
    auditStartDate: "",
    auditEndDate: "",
    registeredDate: "",
    ...overrides,
  };
}
