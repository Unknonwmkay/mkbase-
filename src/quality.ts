import { QUALITY_REPORT_JSON_PATH, QUALITY_REPORT_MD_PATH, WIKI_INDEX_PATH } from "./config.ts";
import { pathExists, readJson, writeJson, writeText } from "./fs-utils.ts";
import { filterMeaningfulSearchTerms, isMeaningfulSearchTerm } from "./search-term-filter.ts";
import type { AuditRecord, SearchIndex, WikiIndex } from "./types.ts";

const REQUIRED_METADATA_FIELDS = [
  "title",
  "institution",
  "year",
  "source",
  "auditType",
  "disposition",
  "issueTitle",
  "sourceUrl",
] as const;

const VALIDATION_QUERIES = [
  "인장관리",
  "법인카드",
  "수의계약",
  "개인정보 위탁관리",
  "정보보안 접근권한",
  "안전관리",
  "AI 시스템 보안가이드",
  "주의",
  "통보-일반",
] as const;

interface MissingFieldSummary {
  readonly field: string;
  readonly missing: number;
  readonly rate: number;
}

interface TermCount {
  readonly term: string;
  readonly count: number;
}

interface RecordSample {
  readonly id: string;
  readonly title: string;
  readonly institution: string;
  readonly year: string;
}

interface CoverageSummary {
  readonly query: string;
  readonly matched: number;
}

interface MetadataQuality {
  readonly missingFields: readonly MissingFieldSummary[];
  readonly invalidYearCount: number;
  readonly invalidYearSamples: readonly RecordSample[];
  readonly apiSourceLinkCount: number;
  readonly institutionVariantCandidates: readonly TermCount[];
  readonly dispositionTop: readonly TermCount[];
  readonly auditTypeTop: readonly TermCount[];
}

interface KeywordQuality {
  readonly keywordAverage: number;
  readonly wikiTermAverage: number;
  readonly keywordZeroCount: number;
  readonly lowKeywordCount: number;
  readonly wikiTermMissingCount: number;
  readonly lowKeywordSamples: readonly RecordSample[];
  readonly highFrequencyTermsMissingWiki: readonly TermCount[];
  readonly validationCoverage: readonly CoverageSummary[];
}

interface WikiKnowledge {
  readonly terms: ReadonlySet<string>;
  readonly caseTermCounts: ReadonlyMap<string, number>;
}

export interface QualityReport {
  readonly generatedAt: string;
  readonly totalRecords: number;
  readonly metadata: MetadataQuality;
  readonly keywords: KeywordQuality;
}

export async function writeQualityReport(index: SearchIndex): Promise<QualityReport> {
  const report = await buildQualityReport(index);
  await writeJson(QUALITY_REPORT_JSON_PATH, report);
  await writeText(QUALITY_REPORT_MD_PATH, qualityReportMarkdown(report));
  return report;
}

export function formatMetadataQuality(report: QualityReport): string {
  const missing = report.metadata.missingFields
    .map((item) => `${item.field}: ${item.missing}건(${formatRate(item.rate)})`)
    .join(", ");
  return [
    "메타데이터 품질 점검 완료",
    `- 전체 사례: ${report.totalRecords}건`,
    `- 필드별 누락: ${missing}`,
    `- 연도 형식 오류: ${report.metadata.invalidYearCount}건`,
    `- API형 원출처 링크: ${report.metadata.apiSourceLinkCount}건`,
    `- 기관명 흔들림 후보: ${report.metadata.institutionVariantCandidates.length}개`,
    `- 리포트: ${QUALITY_REPORT_MD_PATH}, ${QUALITY_REPORT_JSON_PATH}`,
  ].join("\n");
}

export function formatKeywordQuality(report: QualityReport): string {
  return [
    "키워드 품질 점검 완료",
    `- 전체 사례: ${report.totalRecords}건`,
    `- 키워드 평균: ${report.keywords.keywordAverage}개`,
    `- Wiki검색어 평균: ${report.keywords.wikiTermAverage}개`,
    `- 키워드 0건: ${report.keywords.keywordZeroCount}건`,
    `- 키워드 5개 미만: ${report.keywords.lowKeywordCount}건`,
    `- Wiki검색어 누락: ${report.keywords.wikiTermMissingCount}건`,
    `- Wiki 미연결 고빈도 키워드: ${report.keywords.highFrequencyTermsMissingWiki.length}개`,
    `- 리포트: ${QUALITY_REPORT_MD_PATH}, ${QUALITY_REPORT_JSON_PATH}`,
  ].join("\n");
}

async function buildQualityReport(index: SearchIndex): Promise<QualityReport> {
  const wiki = await loadWikiKnowledge();
  return {
    generatedAt: new Date().toISOString(),
    totalRecords: index.records.length,
    metadata: metadataQuality(index.records),
    keywords: keywordQuality(index.records, wiki),
  };
}

function metadataQuality(records: readonly AuditRecord[]): MetadataQuality {
  const invalidYearSamples = records
    .filter((record) => record.year.length > 0 && !/^20\d{2}$/u.test(record.year))
    .slice(0, 30)
    .map(recordSample);

  return {
    missingFields: REQUIRED_METADATA_FIELDS.map((field) => missingField(records, field)),
    invalidYearCount: records.filter((record) => record.year.length > 0 && !/^20\d{2}$/u.test(record.year)).length,
    invalidYearSamples,
    apiSourceLinkCount: records.filter((record) => record.sourceUrl.includes("/api/")).length,
    institutionVariantCandidates: institutionVariants(records),
    dispositionTop: topCounts(records.map((record) => record.disposition || "처분 미지정"), 15),
    auditTypeTop: topCounts(records.map((record) => record.auditType || "감사유형 미지정"), 15),
  };
}

function keywordQuality(records: readonly AuditRecord[], wiki: WikiKnowledge): KeywordQuality {
  const keywordCounts = records.map((record) => record.keywords.length);
  const lowKeywordRecords = records.filter((record) => record.keywords.length < 5);
  const wikiTermCounts = records.map((record) => wiki.caseTermCounts.get(record.id) || 0);
  const keywordFrequency = new Map<string, number>();

  for (const record of records) {
    for (const keyword of record.keywords) {
      if (!isMeaningfulSearchTerm(keyword)) {
        continue;
      }
      const key = normalizeText(keyword);
      if (key.length === 0) {
        continue;
      }
      keywordFrequency.set(keyword, (keywordFrequency.get(keyword) || 0) + 1);
    }
  }

  return {
    keywordAverage: average(keywordCounts),
    wikiTermAverage: average(wikiTermCounts),
    keywordZeroCount: keywordCounts.filter((count) => count === 0).length,
    lowKeywordCount: lowKeywordRecords.length,
    wikiTermMissingCount: wikiTermCounts.filter((count) => count === 0).length,
    lowKeywordSamples: lowKeywordRecords.slice(0, 30).map(recordSample),
    highFrequencyTermsMissingWiki: [...keywordFrequency.entries()]
      .filter(([term, count]) => count >= 100 && !wiki.terms.has(normalizeText(term)))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50)
      .map(([term, count]) => ({ term, count })),
    validationCoverage: VALIDATION_QUERIES.map((query) => ({
      query,
      matched: records.filter((record) => matchesQuery(record, query)).length,
    })),
  };
}

async function loadWikiKnowledge(): Promise<WikiKnowledge> {
  const terms = new Set<string>();
  const caseTermCounts = new Map<string, number>();
  if (!(await pathExists(WIKI_INDEX_PATH))) {
    return { terms, caseTermCounts };
  }
  const wikiIndex = await readJson<WikiIndex>(WIKI_INDEX_PATH);
  for (const node of wikiIndex.nodes) {
    const nodeTerms = filterMeaningfulSearchTerms([node.title, ...node.aliases, ...node.searchTerms]);
    for (const term of nodeTerms) {
      const normalized = normalizeText(term);
      if (normalized) {
        terms.add(normalized);
      }
    }
    for (const caseId of node.relatedCaseIds) {
      caseTermCounts.set(caseId, (caseTermCounts.get(caseId) || 0) + nodeTerms.length);
    }
  }
  return { terms, caseTermCounts };
}

function missingField(records: readonly AuditRecord[], field: typeof REQUIRED_METADATA_FIELDS[number]): MissingFieldSummary {
  const missing = records.filter((record) => !record[field].trim()).length;
  return {
    field,
    missing,
    rate: records.length === 0 ? 0 : missing / records.length,
  };
}

function institutionVariants(records: readonly AuditRecord[]): readonly TermCount[] {
  const groups = new Map<string, Set<string>>();
  for (const record of records) {
    const key = normalizeText(record.institution);
    if (!key) {
      continue;
    }
    const current = groups.get(key) || new Set<string>();
    current.add(record.institution);
    groups.set(key, current);
  }
  return [...groups.entries()]
    .filter(([, names]) => names.size > 1)
    .map(([term, names]) => ({ term: [...names].join(" / ") || term, count: names.size }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 30);
}

function topCounts(values: readonly string[], limit: number): readonly TermCount[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = value.trim() || "미지정";
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term, count]) => ({ term, count }));
}

function matchesQuery(record: AuditRecord, query: string): boolean {
  const target = normalizeText([
    record.title,
    record.institution,
    record.year,
    record.source,
    record.auditType,
    record.disposition,
    record.issueTitle,
    record.keywords.join(" "),
  ].join(" "));
  const normalizedQuery = normalizeText(query);
  const tokens = normalizedQuery.split(/\s+/u).filter((token) => token.length > 0);
  if (target.includes(normalizedQuery)) {
    return true;
  }
  return tokens.length > 0 && tokens.every((token) => target.includes(token));
}

function recordSample(record: AuditRecord): RecordSample {
  return {
    id: record.id,
    title: record.title,
    institution: record.institution,
    year: record.year,
  };
}

function average(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function normalizeText(value: string): string {
  return value.normalize("NFC").toLowerCase().replace(/\s+/g, "");
}

function formatRate(rate: number): string {
  return `${Math.round(rate * 1000) / 10}%`;
}

function qualityReportMarkdown(report: QualityReport): string {
  return `# 키워드 및 메타데이터 품질 리포트

## 결론

- 생성시각: ${report.generatedAt}
- 전체 사례: ${report.totalRecords}건
- 키워드 평균: ${report.keywords.keywordAverage}개
- Wiki검색어 평균: ${report.keywords.wikiTermAverage}개
- Wiki검색어 누락: ${report.keywords.wikiTermMissingCount}건

## 코드

\`\`\`bash
npm run quality:metadata
npm run quality:keywords
\`\`\`

## 상세 설명

### 필드별 누락

${report.metadata.missingFields.map((item) => `- ${item.field}: ${item.missing}건 (${formatRate(item.rate)})`).join("\n")}

### 상위 처분

${report.metadata.dispositionTop.map((item) => `- ${item.term}: ${item.count}건`).join("\n")}

### 상위 감사유형

${report.metadata.auditTypeTop.map((item) => `- ${item.term}: ${item.count}건`).join("\n")}

### Wiki 미연결 고빈도 키워드

${report.keywords.highFrequencyTermsMissingWiki.map((item) => `- ${item.term}: ${item.count}건`).join("\n") || "- 없음"}

### 검증 검색어 커버리지

${report.keywords.validationCoverage.map((item) => `- ${item.query}: ${item.matched}건`).join("\n")}

### 키워드 부족 사례 샘플

${report.keywords.lowKeywordSamples.map((item) => `- ${item.id} | ${item.institution} | ${item.year} | ${item.title}`).join("\n") || "- 없음"}
`;
}
