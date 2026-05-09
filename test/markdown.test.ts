import test from "node:test";
import assert from "node:assert/strict";
import { parseFrontmatter, extractKeywords } from "../src/markdown.ts";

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
    localDeepSearchGuide: "",
    auditStartDate: "",
    auditEndDate: "",
    registeredDate: "",
  });

  assert.ok(keywords.includes("인장관리"));
  assert.ok(keywords.includes("한국방송광고진흥공사"));
});
