import { readFile } from "node:fs/promises";
import { basename, join, relative } from "node:path";
import { CAPTURE_LOG_PATH, WIKI_DIR } from "./config.ts";
import { pathExists, readJson, writeJson, writeText } from "./fs-utils.ts";
import { search } from "./search.ts";
import { toHumanSourceUrl } from "./source-links.ts";
import type { AuditRecord, CaptureEntry, CaptureLog, QueryReinforceOptions, QueryReinforceSummary, SearchResult } from "./types.ts";

interface TopicDefinition {
  readonly name: string;
  readonly title: string;
  readonly summary: string;
  readonly keywords: readonly string[];
}

const DEFAULT_TOPIC: TopicDefinition = {
  name: "미분류_감사사례",
  title: "미분류 감사사례",
  summary: "명확한 주제가 아직 정해지지 않은 검색 기반 감사사례 모음입니다.",
  keywords: [],
};

const TOPICS: readonly TopicDefinition[] = [
  {
    name: "IT_감사사례",
    title: "IT 감사사례",
    summary: "정보보안, 개인정보, 접근권한, 정보시스템, 전산자산, 통신장비 관련 감사사례 모음입니다.",
    keywords: ["IT", "정보보안", "개인정보", "정보시스템", "전산", "정보화", "접근권한", "계정", "보안", "홈페이지", "통신장비", "전산실", "저장매체", "비인가", "프로그램"],
  },
  {
    name: "계약_감사사례",
    title: "계약 감사사례",
    summary: "수의계약, 입찰, 용역, 구매, 발주, 준공 관련 감사사례 모음입니다.",
    keywords: ["계약", "수의계약", "입찰", "용역", "구매", "발주", "준공", "하도급", "낙찰", "계약관리"],
  },
  {
    name: "예산_회계_감사사례",
    title: "예산 회계 감사사례",
    summary: "법인카드, 업무추진비, 여비, 지출, 정산, 회계처리 관련 감사사례 모음입니다.",
    keywords: ["법인카드", "업무추진비", "여비", "출장비", "예산", "회계", "지출", "정산", "집행", "전표", "가수금", "보증료"],
  },
  {
    name: "인사_복무_감사사례",
    title: "인사 복무 감사사례",
    summary: "채용, 승진, 인사, 복무, 징계, 근태 관련 감사사례 모음입니다.",
    keywords: ["채용", "인사", "복무", "징계", "승진", "근태", "휴직", "퇴직", "성과급", "겸직"],
  },
  {
    name: "안전_시설_감사사례",
    title: "안전 시설 감사사례",
    summary: "안전관리, 시설, 공사, 재난, 위험물, 현장관리 관련 감사사례 모음입니다.",
    keywords: ["안전", "안전관리", "시설", "공사", "재난", "위험", "현장", "점검", "시공", "설계"],
  },
  {
    name: "자산_물품_감사사례",
    title: "자산 물품 감사사례",
    summary: "재물조사, 물품, 비품, 차량, 자산관리, 인장관리 관련 감사사례 모음입니다.",
    keywords: ["자산", "물품", "비품", "재물조사", "차량", "인장관리", "재고", "장비", "취득", "처분"],
  },
];

export async function reinforceQuery(options: QueryReinforceOptions): Promise<QueryReinforceSummary> {
  const results = await search({
    query: options.query,
    limit: options.limit,
    institution: options.institution,
    year: options.year,
    disposition: options.disposition,
    json: false,
    fullText: options.fullText,
  });
  const selectedResults = results.filter((result) => result.score >= options.minScore);
  const topic = options.topic ? topicFromName(options.topic) : inferTopicDefinition(options.query, selectedResults);
  const capturedAt = kstTimestamp();
  const searchLogPath = await writeSearchLog(options.query, results, selectedResults, topic, capturedAt);
  const topicWikiPath = join(WIKI_DIR, "주제", `${topic.name}.md`);
  const captureLog = await readCaptureLog();
  const knownKeys = new Set(captureLog.captures.map((entry) => entry.key));
  const newResults = selectedResults.filter((result) => !knownKeys.has(captureKey(topic.name, result.record.id)));

  if (newResults.length > 0) {
    await updateTopicWiki(topicWikiPath, topic, options.query, searchLogPath, capturedAt, newResults);
  } else if (!(await pathExists(topicWikiPath))) {
    await updateTopicWiki(topicWikiPath, topic, options.query, searchLogPath, capturedAt, []);
  }

  const newEntries = newResults.map((result): CaptureEntry => ({
    key: captureKey(topic.name, result.record.id),
    recordId: result.record.id,
    topicName: topic.name,
    query: options.query,
    score: result.score,
    capturedAt,
    searchLogPath,
    topicWikiPath,
  }));
  await writeJson(CAPTURE_LOG_PATH, {
    generatedAt: new Date().toISOString(),
    captures: [...captureLog.captures, ...newEntries],
  });

  return {
    query: options.query,
    topicName: topic.name,
    searchLogPath,
    topicWikiPath,
    totalResults: results.length,
    selectedResults: selectedResults.length,
    newlyCaptured: newResults.length,
    skippedDuplicates: selectedResults.length - newResults.length,
  };
}

export function inferTopicName(query: string, records: readonly AuditRecord[]): string {
  const results = records.map((record): SearchResult => ({ record, score: 1, matchedFields: [], snippets: [] }));
  return inferTopicDefinition(query, results).name;
}

export function formatQueryReinforceSummary(summary: QueryReinforceSummary): string {
  return [
    "검색 결과 지식화 완료",
    `- 검색어: ${summary.query}`,
    `- 주제 위키: ${summary.topicName}`,
    `- 전체 검색 결과: ${summary.totalResults}건`,
    `- 선별 결과: ${summary.selectedResults}건`,
    `- 신규 추가: ${summary.newlyCaptured}건`,
    `- 중복 제외: ${summary.skippedDuplicates}건`,
    `- 검색기록: ${summary.searchLogPath}`,
    `- 주제 파일: ${summary.topicWikiPath}`,
  ].join("\n");
}

function inferTopicDefinition(query: string, results: readonly SearchResult[]): TopicDefinition {
  const target = [
    query,
    ...results.flatMap((result) => [
      result.record.title,
      result.record.issueTitle,
      result.record.auditType,
      result.record.disposition,
      result.record.fileName,
      result.record.keywords.join(" "),
    ]),
  ].join(" ");

  let bestTopic = DEFAULT_TOPIC;
  let bestScore = 0;
  for (const topic of TOPICS) {
    const score = topic.keywords.reduce((sum, keyword) => sum + keywordScore(target, keyword), 0);
    if (score > bestScore) {
      bestTopic = topic;
      bestScore = score;
    }
  }
  return bestScore > 0 ? bestTopic : DEFAULT_TOPIC;
}

function topicFromName(name: string): TopicDefinition {
  const normalized = safeFileName(name);
  return TOPICS.find((topic) => topic.name === normalized || topic.title === name) || {
    ...DEFAULT_TOPIC,
    name: normalized,
    title: name.replace(/_/g, " "),
    summary: `${name.replace(/_/g, " ")} 관련 검색 기반 감사사례 모음입니다.`,
  };
}

async function writeSearchLog(
  query: string,
  results: readonly SearchResult[],
  selectedResults: readonly SearchResult[],
  topic: TopicDefinition,
  capturedAt: string,
): Promise<string> {
  const date = capturedAt.slice(0, 10);
  const time = capturedAt.slice(11, 19).replace(/:/g, "");
  const filePath = join(WIKI_DIR, "검색기록", date, `${time}_${safeFileName(query)}.md`);
  const lines = [
    `# ${query}`,
    "",
    "## 결론",
    "",
    `검색어 \`${query}\`의 결과를 \`[[주제/${topic.name}]]\` 후보 지식으로 기록했습니다.`,
    "",
    "## 코드",
    "",
    "```bash",
    `npm run search -- "${query}"`,
    `npm run reinforce:query -- "${query}"`,
    "```",
    "",
    "## 상세 설명",
    "",
    `- 검색 시각: ${capturedAt}`,
    `- 추정 주제: [[주제/${topic.name}]]`,
    `- 전체 결과: ${results.length}건`,
    `- 위키 반영 후보: ${selectedResults.length}건`,
    "",
    "## 검색 결과",
    "",
    resultTable(results),
    "",
  ];
  await writeText(filePath, lines.join("\n"));
  return filePath;
}

async function updateTopicWiki(
  topicWikiPath: string,
  topic: TopicDefinition,
  query: string,
  searchLogPath: string,
  capturedAt: string,
  newResults: readonly SearchResult[],
): Promise<void> {
  const existing = await readTextIfExists(topicWikiPath);
  let next = existing || buildTopicWikiBase(topic);
  const searchMarker = `<!-- search-log:${searchLogPath} -->`;
  const searchLine = `${searchMarker}\n- ${capturedAt} | \`${query}\` | [[${wikiTarget(searchLogPath)}]]`;
  const caseLines = newResults.flatMap((result) => [
    `<!-- case:${result.record.id} -->`,
    topicCaseLine(result),
  ]);
  if (!next.includes(searchMarker)) {
    next = appendAfterHeading(next, "## 관련 검색기록", searchLine);
  }
  if (caseLines.length > 0) {
    next = `${next.trimEnd()}\n\n${caseLines.join("\n")}\n`;
  }
  await writeText(topicWikiPath, `${next}\n`);
}

function buildTopicWikiBase(topic: TopicDefinition): string {
  return `# [[${topic.title}]]

## 결론

${topic.summary}

## 코드

\`\`\`bash
npm run search -- "${topic.keywords[0] || topic.title}"
npm run reinforce:query -- "${topic.keywords[0] || topic.title}"
\`\`\`

## 상세 설명

검색 결과 중 점수 기준을 넘은 사례를 중복 없이 누적합니다.

## 관련 검색기록

## 누적 사례
`;
}

function topicCaseLine(result: SearchResult): string {
  const record = result.record;
  return [
    `- ${record.year || "-"} | ${record.institution || "-"} | ${record.disposition || "-"} | ${record.issueTitle || record.title}`,
    `  - 원출처: ${humanSourceUrl(record.sourceUrl) || "-"}`,
    ...optionalLine("GitHub", record.githubUrl),
    `  - 원본: \`${workspaceRelativePath(record.markdownPath)}\``,
    ...snippetLines(result.snippets),
    `  - 검색점수: ${result.score}`,
  ].join("\n");
}

function resultTable(results: readonly SearchResult[]): string {
  if (results.length === 0) {
    return "검색 결과가 없습니다.";
  }
  const header = "| 기관 | 연도 | 처분 | 지적사항 | 원출처 | 원본 |";
  const divider = "|---|---:|---|---|---|---|";
  const rows = results.map((result) => {
    const record = result.record;
    return [
      tableCell(record.institution || "-"),
      tableCell(record.year || "-"),
      tableCell(record.disposition || "-"),
      tableCell(record.issueTitle || record.title),
      linkCell("원출처", humanSourceUrl(record.sourceUrl)),
      tableCell(workspaceRelativePath(record.markdownPath)),
    ].join(" | ");
  });
  return [header, divider, ...rows.map((row) => `| ${row} |`)].join("\n");
}

async function readCaptureLog(): Promise<CaptureLog> {
  if (!(await pathExists(CAPTURE_LOG_PATH))) {
    return {
      generatedAt: new Date().toISOString(),
      captures: [],
    };
  }
  return readJson<CaptureLog>(CAPTURE_LOG_PATH);
}

async function readTextIfExists(path: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return "";
  }
}

function captureKey(topicName: string, recordId: string): string {
  return `${topicName}:${recordId}`;
}

function appendAfterHeading(markdown: string, heading: string, block: string): string {
  if (!markdown.includes(heading)) {
    return `${markdown.trimEnd()}\n\n${heading}\n\n${block}\n`;
  }
  return markdown.replace(heading, `${heading}\n\n${block}`);
}

function keywordScore(target: string, keyword: string): number {
  const normalizedTarget = target.toLowerCase();
  const normalizedKeyword = keyword.toLowerCase();
  if (!normalizedTarget.includes(normalizedKeyword)) {
    return 0;
  }
  return normalizedKeyword.length >= 4 ? 2 : 1;
}

function workspaceRelativePath(path: string): string {
  const relativePath = relative(process.cwd(), path);
  const displayPath = relativePath.startsWith("..") ? path : relativePath;
  return displayPath.replace(/\\/g, "/").normalize("NFC");
}

function wikiTarget(path: string): string {
  return path.replace(/^10_Wiki[\\/]/, "").replace(/\.md$/, "").split(/[\\/]/).join("/");
}

function linkCell(label: string, url: string): string {
  return url ? `[${label}](${url})` : "-";
}

function humanSourceUrl(url: string): string {
  return url ? toHumanSourceUrl(url) : "";
}

function optionalLine(label: string, value: string): string[] {
  return value ? [`  - ${label}: ${value}`] : [];
}

function snippetLines(snippets: readonly string[]): string[] {
  if (snippets.length === 0) {
    return [];
  }

  return [
    "  - 본문 미리보기:",
    ...snippets.map((snippet) => `    · ${snippet}`),
  ];
}

function tableCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ").trim() || "-";
}

function kstTimestamp(): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());
  return parts.replace(" ", "T");
}

function safeFileName(value: string): string {
  const safe = value
    .normalize("NFC")
    .replace(/[/:*?"<>|\\]/g, "_")
    .replace(/\s+/g, "_")
    .slice(0, 120);
  return safe || basename(DEFAULT_TOPIC.name);
}
