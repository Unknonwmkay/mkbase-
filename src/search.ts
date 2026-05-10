import { readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { SEARCH_INDEX_PATH } from "./config.ts";
import { readJson } from "./fs-utils.ts";
import type { AuditRecord, SearchIndex, SearchOptions, SearchResult } from "./types.ts";

export async function search(options: SearchOptions): Promise<readonly SearchResult[]> {
  const index = await readJson<SearchIndex>(SEARCH_INDEX_PATH);
  const queryTokens = tokenize(options.query);
  const results: SearchResult[] = [];

  for (const record of index.records) {
    if (!matchesFilters(record, options)) {
      continue;
    }

    const scored = await scoreRecord(record, queryTokens, options.fullText, index.sourceRoot);
    if (scored.score > 0) {
      results.push(scored);
    }
  }

  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, options.limit);
}

export function formatResults(results: readonly SearchResult[]): string {
  if (results.length === 0) {
    return "검색 결과가 없습니다.\n";
  }

  return results
    .map((result, index) => {
      const record = result.record;
      return [
        `${index + 1}. ${record.title}`,
        `   - 점수: ${result.score}`,
        `   - 기관/연도: ${record.institution || "-"} / ${record.year || "-"}`,
        `   - 감사유형/처분: ${record.auditType || "-"} / ${record.disposition || "-"}`,
        `   - 지적사항: ${record.issueTitle || "-"}`,
        `   - 키워드: ${record.keywords.join(", ") || "-"}`,
        `   - 원출처 링크: ${record.sourceUrl || "-"}`,
        `   - 원본 Markdown 경로: ${record.markdownPath}`,
        `   - GitHub 백업 링크(설정 시): ${record.githubUrl || "-"}`,
        `   - 매칭 필드: ${result.matchedFields.join(", ")}`,
      ].join("\n");
    })
    .join("\n\n")
    .concat("\n");
}

function matchesFilters(record: AuditRecord, options: SearchOptions): boolean {
  if (options.institution && record.institution !== options.institution) {
    return false;
  }
  if (options.year && record.year !== options.year) {
    return false;
  }
  if (options.disposition && !record.disposition.includes(options.disposition)) {
    return false;
  }
  return true;
}

async function scoreRecord(
  record: AuditRecord,
  queryTokens: readonly string[],
  fullText: boolean,
  sourceRoot: string,
): Promise<SearchResult> {
  const fields = [
    { name: "제목", value: record.title, weight: 10 },
    { name: "지적사항", value: record.issueTitle, weight: 8 },
    { name: "키워드", value: record.keywords.join(" "), weight: 7 },
    { name: "처분", value: record.disposition, weight: 5 },
    { name: "기관", value: record.institution, weight: 4 },
    { name: "감사유형", value: record.auditType, weight: 4 },
    { name: "파일명", value: record.fileName, weight: 3 },
    { name: "원문경로", value: record.markdownPath, weight: 2 },
  ] as const;

  let score = 0;
  const matchedFields = new Set<string>();
  for (const token of queryTokens) {
    for (const field of fields) {
      if (field.value.toLowerCase().includes(token.toLowerCase())) {
        score += field.weight;
        matchedFields.add(field.name);
      }
    }
  }

  if (fullText) {
    const body = await readBody(resolveMarkdownPath(record, sourceRoot));
    for (const token of queryTokens) {
      if (body.toLowerCase().includes(token.toLowerCase())) {
        score += 1;
        matchedFields.add("본문");
      }
    }
  }

  return {
    record,
    score,
    matchedFields: [...matchedFields],
  };
}

async function readBody(path: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return "";
  }
}

function resolveMarkdownPath(record: AuditRecord, sourceRoot: string): string {
  if (isAbsolute(record.markdownPath)) {
    return record.markdownPath;
  }
  if (record.markdownPath.startsWith("00_Raw/") || record.markdownPath.startsWith("00_Raw\\")) {
    return record.markdownPath;
  }
  if (!sourceRoot) {
    return record.markdownPath;
  }
  return join(sourceRoot, record.markdownPath || record.relativePath);
}

function tokenize(query: string): string[] {
  return query
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
}
