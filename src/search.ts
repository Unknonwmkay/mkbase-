import { readFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";
import { readSearchIndex } from "./search-index.ts";
import { wikiSearchContext } from "./wiki.ts";
import type { AuditRecord, SearchOptions, SearchResult } from "./types.ts";

export async function search(options: SearchOptions): Promise<readonly SearchResult[]> {
  const index = await readSearchIndex();
  const baseTokens = tokenizeSearchQuery(options.query);
  const wikiContext = await wikiSearchContext(options.query, baseTokens);
  const results: SearchResult[] = [];

  for (const record of index.records) {
    if (record.hasFileText === false) {
      continue;
    }

    if (!matchesFilters(record, options)) {
      continue;
    }

    const scored = await scoreRecord(record, wikiContext.expandedTokens, options.fullText, index.sourceRoot);
    const wikiBoost = wikiContext.caseBoosts.get(record.id) || 0;
    const score = scored.score + wikiBoost;
    if (score > 0) {
      results.push({
        ...scored,
        score,
        matchedFields: wikiBoost > 0 ? uniqueStrings([...scored.matchedFields, "Wiki"]) : scored.matchedFields,
        relatedWiki: wikiContext.caseWikiHits.get(record.id) || [],
      });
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
        `   - 기관/연도: ${record.institution || "-"} / ${record.year || "-"}`,
        `   - 감사유형/처분: ${record.auditType || "-"} / ${record.disposition || "-"}`,
        `   - 지적사항: ${record.issueTitle || "-"}`,
        `   - 키워드: ${record.keywords.join(", ") || "-"}`,
        `   - 원출처 링크: ${record.sourceUrl || "-"}`,
        ...markdownPathLines(record.markdownPath),
        ...relatedWikiLines(result.relatedWiki),
        ...snippetLines(result.snippets),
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

    return {
      record,
      score,
      matchedFields: [...matchedFields],
      snippets: buildBodySnippets(body, queryTokens),
      relatedWiki: [],
    };
  }

  return {
    record,
    score,
    matchedFields: [...matchedFields],
    snippets: [],
    relatedWiki: [],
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

function markdownPathLines(path: string): string[] {
  const displayPath = normalizeDisplayPath(path);
  const folder = dirname(displayPath);
  const file = basename(displayPath);

  if (folder === ".") {
    return [`   - 원본 Markdown 파일: ${file}`];
  }

  return [
    `   - 원본 Markdown 폴더: ${folder}`,
    `   - 원본 Markdown 파일: ${file}`,
  ];
}

function normalizeDisplayPath(path: string): string {
  return path.replace(/\\/g, "/").normalize("NFC");
}

function snippetLines(snippets: readonly string[]): string[] {
  if (snippets.length === 0) {
    return [];
  }

  return [
    "   - 본문 미리보기:",
    ...snippets.map((snippet) => `     · ${snippet}`),
  ];
}

function relatedWikiLines(relatedWiki: SearchResult["relatedWiki"]): string[] {
  if (relatedWiki.length === 0) {
    return [];
  }
  return [`   - 관련 Wiki: ${relatedWiki.slice(0, 5).map((hit) => hit.wikiPath).join(", ")}`];
}

function buildBodySnippets(markdown: string, queryTokens: readonly string[]): string[] {
  const lines = bodyLines(markdown);
  const lowerTokens = queryTokens.map((token) => token.toLowerCase());
  const snippets: string[] = [];
  const seen = new Set<string>();

  for (const token of lowerTokens) {
    const lineIndex = lines.findIndex((line) => line.toLowerCase().includes(token));
    if (lineIndex < 0) {
      continue;
    }

    const snippet = compactSnippet(lines.slice(Math.max(0, lineIndex - 1), lineIndex + 2).join(" "));
    if (seen.has(snippet)) {
      continue;
    }
    seen.add(snippet);
    snippets.push(snippet);
    if (snippets.length >= 2) {
      break;
    }
  }

  return snippets;
}

function bodyLines(markdown: string): string[] {
  const bodyStart = markdown.indexOf("## 파일 전문");
  const content = bodyStart >= 0 ? markdown.slice(bodyStart) : markdown.replace(/^---\n[\s\S]*?\n---\n?/, "");
  return content
    .replace(/```(?:text)?/g, "")
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\s+/g, " "))
    .filter((line) => line.length > 0)
    .filter((line) => line !== "## 파일 전문");
}

function compactSnippet(value: string): string {
  const normalized = value.normalize("NFC").replace(/\s+/g, " ").trim();
  if (normalized.length <= 220) {
    return normalized;
  }
  return `${normalized.slice(0, 217)}...`;
}

export function tokenizeSearchQuery(query: string): string[] {
  const tokens = query
    .split(/\s+/)
    .flatMap((token) => expandQueryToken(token.trim()))
    .filter((token) => token.length > 0);
  const seen = new Set<string>();
  return tokens.filter((token) => {
    const key = token.toLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function expandQueryToken(token: string): readonly string[] {
  if (!token) {
    return [];
  }

  const tokens = [token];
  const stripped = token.replace(/(감사사례|감사|사례|관련)$/u, "");
  if (stripped && stripped !== token) {
    tokens.push(stripped);
  }

  for (const keyword of COMPOUND_QUERY_KEYWORDS) {
    if (token.toLowerCase().includes(keyword.toLowerCase())) {
      tokens.push(keyword);
    }
  }

  return tokens;
}

const COMPOUND_QUERY_KEYWORDS = [
  "IT",
  "AI",
  "정보보안",
  "개인정보",
  "정보시스템",
  "정보화",
  "전산",
  "데이터",
  "접근권한",
  "계정",
  "수의계약",
  "법인카드",
  "안전관리",
  "인장관리",
] as const;

function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (seen.has(value)) {
      continue;
    }
    seen.add(value);
    result.push(value);
  }
  return result;
}
