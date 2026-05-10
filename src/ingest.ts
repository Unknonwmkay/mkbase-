import { isAbsolute, join, relative } from "node:path";
import { rm } from "node:fs/promises";
import { findMarkdownFiles, writeJson } from "./fs-utils.ts";
import { GRAPH_PATH, META_INDEX_PATH, NOTION_CSV_PATH, NOTION_EXPORT_PATH, POLICY_PATH, RAW_MANIFEST_PATH, WIKI_DIR } from "./config.ts";
import { parseAuditMarkdown } from "./markdown.ts";
import { writeSearchIndex } from "./search-index.ts";
import type { AuditRecord, Graph, GraphEdge, GraphNode, IngestOptions, SearchIndex } from "./types.ts";
import { writeText } from "./fs-utils.ts";

export async function ingest(options: IngestOptions): Promise<SearchIndex> {
  const files = await findMarkdownFiles(options.sourceRoot, options.limit, options.institutions);
  const records: AuditRecord[] = [];

  for (const file of files) {
    records.push(await parseAuditMarkdown(file, options.sourceRoot, options.githubBaseUrl));
  }

  const index: SearchIndex = {
    generatedAt: new Date().toISOString(),
    sourceRoot: workspaceRelativePath(options.sourceRoot),
    recordCount: records.length,
    records,
  };

  await writeSearchIndex(index);
  await writeJson(RAW_MANIFEST_PATH, {
    generatedAt: index.generatedAt,
    sourceRoot: index.sourceRoot,
    fileCount: files.length,
    files: files.map((file) => relative(options.sourceRoot, file)),
  });
  await writeNotionExports(records);
  await reinforceFromIndex(index);
  return index;
}

export async function reinforceFromIndex(index: SearchIndex): Promise<void> {
  const graph = buildGraph(index.records);
  await writeJson(GRAPH_PATH, graph);
  await writeText(META_INDEX_PATH, buildMetaIndex(index));
  await writeText(POLICY_PATH, buildPolicy());
  await writeWikiDocuments(index.records);
}

function buildGraph(records: readonly AuditRecord[]): Graph {
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];

  function addNode(node: GraphNode): void {
    if (!nodes.has(node.id)) {
      nodes.set(node.id, node);
    }
  }

  for (const record of records) {
    const caseId = `case:${record.id}`;
    addNode({ id: caseId, label: record.title, type: "case" });

    if (record.institution) {
      const id = `institution:${record.institution}`;
      addNode({ id, label: record.institution, type: "institution" });
      edges.push({ from: caseId, to: id, type: "belongs_to" });
    }

    if (record.year) {
      const id = `year:${record.year}`;
      addNode({ id, label: record.year, type: "year" });
      edges.push({ from: caseId, to: id, type: "year" });
    }

    if (record.disposition) {
      const id = `disposition:${record.disposition}`;
      addNode({ id, label: record.disposition, type: "disposition" });
      edges.push({ from: caseId, to: id, type: "has_disposition" });
    }

    for (const keyword of record.keywords.slice(0, 5)) {
      const id = `keyword:${keyword}`;
      addNode({ id, label: keyword, type: "keyword" });
      edges.push({ from: caseId, to: id, type: "tagged" });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    nodes: [...nodes.values()],
    edges,
  };
}

function buildMetaIndex(index: SearchIndex): string {
  const byInstitution = countBy(index.records, (record) => record.institution || "미상");
  const searchableRecords = index.records.filter((record) => record.hasFileText !== false);
  const missingTextCount = index.recordCount - searchableRecords.length;
  const topInstitutions = [...byInstitution.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([name, count]) => `- ${name}: ${count}건`)
    .join("\n");

  return `# 감사사례 지식베이스 Index

## 결론

총 ${index.recordCount}건의 감사사례가 인덱싱되어 있고, 이 중 ${searchableRecords.length}건이 검색 대상입니다.

## 코드

\`\`\`bash
npm run search -- "인장관리"
npm run search -- "법인카드" -- --institution 한국철도공사
\`\`\`

## 상세 설명

- 생성 시각: ${index.generatedAt}
- 원본 루트: ${index.sourceRoot}
- 텍스트 추출 실패 제외: ${missingTextCount}건

## 기관별 상위 건수

${topInstitutions}
`;
}

function buildPolicy(): string {
  return `# Policy

## 결론

노션에는 요약 없이 메타데이터와 키워드만 동기화합니다.

## 코드

- 원출처 링크는 사람이 웹에서 볼 수 있는 공개 상세 URL을 우선 사용합니다.
- CLI 결과에는 원출처 링크와 원본 Markdown 파일 경로를 항상 함께 표시합니다.

## 상세 설명

- 원문 전문 검색은 로컬 CLI와 Markdown 원본에서 수행합니다.
- 원본 Markdown의 파일 전문이 '[텍스트 추출 결과 없음]'인 건은 검색 결과에서 제외합니다.
- GitHub 백업 링크는 관리자가 별도로 설정한 경우에만 보조 링크로 사용합니다.
`;
}

async function writeWikiDocuments(records: readonly AuditRecord[]): Promise<void> {
  await cleanGeneratedWikiDirectories();
  await writeText(join(WIKI_DIR, "검색_가이드.md"), buildSearchGuide());

  const byInstitution = groupBy(records, (record) => record.institution || "미상");
  const institutionLines = [...byInstitution.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "ko"))
    .map(([name, items]) => `- [[기관/${safeFileName(name)}]]: ${items.length}건`)
    .join("\n");
  await writeText(join(WIKI_DIR, "기관.md"), `# 기관\n\n${institutionLines}\n`);

  for (const [name, items] of byInstitution.entries()) {
    const lines = items
      .slice(0, 100)
      .map((record) => `- ${record.year} | ${record.disposition || "-"} | ${record.title} | ${record.sourceUrl || "-"}`)
      .join("\n");
    await writeText(join(WIKI_DIR, "기관", `${safeFileName(name)}.md`), `# ${name}\n\n## 감사사례\n\n${lines}\n`);
  }

  const byDisposition = groupBy(records, (record) => record.disposition || "미상");
  const dispositionLines = [...byDisposition.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "ko"))
    .map(([name, items]) => `- [[처분/${safeFileName(name)}]]: ${items.length}건`)
    .join("\n");
  await writeText(join(WIKI_DIR, "처분.md"), `# 처분\n\n${dispositionLines}\n`);

  for (const [name, items] of byDisposition.entries()) {
    const lines = items
      .slice(0, 100)
      .map((record) => `- ${record.institution} | ${record.year} | ${record.issueTitle || record.title} | ${record.sourceUrl || "-"}`)
      .join("\n");
    await writeText(join(WIKI_DIR, "처분", `${safeFileName(name)}.md`), `# ${name}\n\n## 감사사례\n\n${lines}\n`);
  }

  await writeText(join(WIKI_DIR, "스킬.md"), buildSkillDoc());
}

async function cleanGeneratedWikiDirectories(): Promise<void> {
  await rm(join(WIKI_DIR, "기관"), { recursive: true, force: true });
  await rm(join(WIKI_DIR, "처분"), { recursive: true, force: true });
}

function buildSearchGuide(): string {
  return `# 검색 가이드

## 결론

검색 방법과 검색 결과 해석은 루트의 \`README.md\`로 통합했습니다.

## 코드

\`\`\`bash
npm run search -- "개인정보보호"
npm run search -- "법인카드" -- --full-text
\`\`\`

## 상세 설명

이 문서는 Wiki 안에서 기존 링크가 끊기지 않도록 남겨둔 안내문입니다.

일반 검색, 본문 검색, 기관/연도/처분 필터, 검색 결과를 Wiki에 축적하는 방법은 \`README.md\`를 기준으로 확인합니다.
`;
}

function buildSkillDoc(): string {
  return `# P-Reinforce 감사사례 스킬

## 결론

감사사례 원문을 훼손하지 않고 메타데이터, 키워드, 관계 그래프를 강화합니다.

## 코드

- \`npm run ingest\`: 원본 Markdown에서 메타데이터를 추출합니다.
- \`npm run reinforce\`: Wiki와 Graph를 갱신합니다.
- \`npm run notion:sync\`: 노션용 카탈로그를 생성합니다.

## 상세 설명

노션용 요약은 만들지 않습니다. 원문 전문은 로컬 Markdown에서 확인합니다. GitHub 백업 링크는 관리자가 별도로 설정한 경우에만 사용합니다.
`;
}

function countBy(records: readonly AuditRecord[], selector: (record: AuditRecord) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const record of records) {
    const key = selector(record);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

function groupBy(records: readonly AuditRecord[], selector: (record: AuditRecord) => string): Map<string, AuditRecord[]> {
  const groups = new Map<string, AuditRecord[]>();
  for (const record of records) {
    const key = selector(record);
    const group = groups.get(key) || [];
    group.push(record);
    groups.set(key, group);
  }
  return groups;
}

function safeFileName(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[/:*?"<>|\\]/g, "_")
    .replace(/\s+/g, "_")
    .slice(0, 120) || "미상";
}

function workspaceRelativePath(path: string): string {
  if (!isAbsolute(path)) {
    return path;
  }
  const relativePath = relative(process.cwd(), path);
  if (!relativePath.startsWith("..") && !isAbsolute(relativePath)) {
    return relativePath;
  }
  return relativePath;
}

async function writeNotionExports(records: readonly AuditRecord[]): Promise<void> {
  const rows = records.map((record) => ({
    제목: record.title,
    기관: record.institution,
    연도: record.year,
    원천: record.source,
    감사유형: record.auditType,
    처분: record.disposition,
    지적사항제목: record.issueTitle,
    키워드: record.keywords.join(", "),
    원출처링크: record.sourceUrl,
    GitHub백업링크: record.githubUrl,
    심층검색안내: record.localDeepSearchGuide,
  }));
  await writeJson(NOTION_EXPORT_PATH, rows);
  await writeText(NOTION_CSV_PATH, toCsv(rows));
}

function toCsv(rows: readonly Record<string, string>[]): string {
  if (rows.length === 0) {
    return "";
  }

  const headers = Object.keys(rows[0] ?? {});
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(headers.map((header) => csvEscape(row[header] || "")).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}
