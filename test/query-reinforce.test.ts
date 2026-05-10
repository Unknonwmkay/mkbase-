import test from "node:test";
import assert from "node:assert/strict";
import { inferTopicName } from "../src/query-reinforce.ts";
import type { AuditRecord } from "../src/types.ts";

test("IT 관련 검색어와 감사사례를 IT 주제로 분류한다", () => {
  const topic = inferTopicName("정보보안", [
    makeRecord({
      title: "정보보안 관리실태 조사",
      issueTitle: "정보보안업무규정 관리 미흡",
      keywords: ["정보보안", "접근권한", "개인정보"],
    }),
  ]);

  assert.equal(topic, "IT_감사사례");
});

test("계약 관련 검색어와 감사사례를 계약 주제로 분류한다", () => {
  const topic = inferTopicName("수의계약", [
    makeRecord({
      title: "소액 수의계약 실태 점검",
      issueTitle: "소액수의계약 업무처리 부적정",
      keywords: ["수의계약", "계약관리"],
    }),
  ]);

  assert.equal(topic, "계약_감사사례");
});

function makeRecord(overrides: Partial<AuditRecord>): AuditRecord {
  return {
    id: "case-1",
    title: "",
    institution: "",
    year: "",
    source: "",
    auditType: "",
    auditField: "",
    disposition: "",
    issueTitle: "",
    keywords: [],
    sourceUrl: "",
    githubUrl: "",
    markdownPath: "",
    relativePath: "",
    fileName: "",
    hasFileText: true,
    localDeepSearchGuide: "",
    auditStartDate: "",
    auditEndDate: "",
    registeredDate: "",
    ...overrides,
  };
}
