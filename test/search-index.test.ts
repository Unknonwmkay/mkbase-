import test from "node:test";
import assert from "node:assert/strict";
import { planSearchIndexShards } from "../src/search-index.ts";
import type { AuditRecord, SearchIndex } from "../src/types.ts";

test("검색 인덱스를 지정한 크기 이하 shard로 나눈다", () => {
  const index: SearchIndex = {
    generatedAt: "2026-05-10T00:00:00.000Z",
    sourceRoot: "00_Raw/MD_건별_신규크롤링",
    recordCount: 12,
    records: Array.from({ length: 12 }, (_, index) => auditRecord(index + 1)),
  };

  const shards = planSearchIndexShards(index, 2_500);

  assert.ok(shards.length > 1);
  assert.deepEqual(
    shards.flatMap((shard) => JSON.parse(shard.text).records.map((record: AuditRecord) => record.id)),
    index.records.map((record) => record.id),
  );

  for (const shard of shards) {
    assert.ok(shard.byteSize <= 2_500);
  }
});

function auditRecord(sequence: number): AuditRecord {
  const id = `case-${sequence}`;
  return {
    id,
    title: `테스트 감사사례 ${sequence} ${"검색".repeat(20)}`,
    institution: "테스트기관",
    year: "2026",
    source: "공공감사포털",
    auditType: "특정감사",
    auditField: "계약",
    disposition: "주의",
    issueTitle: `지적사항 ${sequence}`,
    keywords: ["계약", "주의", "테스트"],
    sourceUrl: `https://example.test/${id}`,
    githubUrl: "",
    markdownPath: `00_Raw/sample/${id}.md`,
    relativePath: `sample/${id}.md`,
    fileName: `${id}.md`,
    hasFileText: true,
    localDeepSearchGuide: "",
    auditStartDate: "",
    auditEndDate: "",
    registeredDate: "2026-05-10",
  };
}
