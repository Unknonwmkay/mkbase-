export type CommandName =
  | "ingest"
  | "search"
  | "reinforce"
  | "reinforce:query"
  | "wiki:compile"
  | "wiki:expand"
  | "wiki:query"
  | "wiki:lint"
  | "quality:metadata"
  | "quality:keywords"
  | "check"
  | "check:share"
  | "llm:check"
  | "sanitize:paths"
  | "raw:source-links"
  | "raw:missing-text";

export type FrontmatterValue = string | number | boolean | null;

export interface Frontmatter {
  readonly [key: string]: FrontmatterValue;
}

export interface AuditRecord {
  readonly id: string;
  readonly title: string;
  readonly institution: string;
  readonly year: string;
  readonly source: string;
  readonly auditType: string;
  readonly auditField: string;
  readonly disposition: string;
  readonly issueTitle: string;
  readonly keywords: readonly string[];
  readonly sourceUrl: string;
  readonly githubUrl: string;
  readonly markdownPath: string;
  readonly relativePath: string;
  readonly fileName: string;
  readonly hasFileText: boolean;
  readonly localDeepSearchGuide: string;
  readonly auditStartDate: string;
  readonly auditEndDate: string;
  readonly registeredDate: string;
}

export interface SearchIndex {
  readonly generatedAt: string;
  readonly sourceRoot: string;
  readonly recordCount: number;
  readonly records: readonly AuditRecord[];
}

export interface SearchIndexShard extends SearchIndex {
  readonly shardId: string;
}

export interface SearchIndexShardSummary {
  readonly id: string;
  readonly path: string;
  readonly recordCount: number;
  readonly byteSize: number;
  readonly firstRecordId: string;
  readonly lastRecordId: string;
}

export interface SearchIndexManifest {
  readonly generatedAt: string;
  readonly sourceRoot: string;
  readonly recordCount: number;
  readonly shardSizeLimitBytes: number;
  readonly shards: readonly SearchIndexShardSummary[];
}

export interface IngestOptions {
  readonly sourceRoot: string;
  readonly githubBaseUrl: string;
  readonly limit: number | null;
  readonly institutions: readonly string[];
}

export interface SearchOptions {
  readonly query: string;
  readonly limit: number;
  readonly institution: string;
  readonly year: string;
  readonly disposition: string;
  readonly json: boolean;
  readonly fullText: boolean;
}

export interface SearchResult {
  readonly record: AuditRecord;
  readonly score: number;
  readonly matchedFields: readonly string[];
  readonly snippets: readonly string[];
  readonly relatedWiki: readonly WikiSearchHit[];
}

export type WikiNodeType =
  | "concept"
  | "domain"
  | "pattern"
  | "control"
  | "basis"
  | "disposition"
  | "audit_type"
  | "institution_issue"
  | "trend"
  | "query_entry";

export type WikiEdgeType =
  | "related_to"
  | "uses_basis"
  | "has_pattern"
  | "has_control"
  | "appears_in"
  | "same_intent";

export interface WikiNode {
  readonly id: string;
  readonly type: WikiNodeType;
  readonly title: string;
  readonly aliases: readonly string[];
  readonly searchTerms: readonly string[];
  readonly relatedCaseIds: readonly string[];
  readonly relatedNodeIds: readonly string[];
  readonly wikiPath: string;
  readonly evidenceCount: number;
}

export interface WikiEdge {
  readonly from: string;
  readonly to: string;
  readonly type: WikiEdgeType;
}

export interface WikiIndex {
  readonly generatedAt: string;
  readonly nodes: readonly WikiNode[];
  readonly edges: readonly WikiEdge[];
}

export interface WikiSearchHit {
  readonly id: string;
  readonly title: string;
  readonly type: WikiNodeType;
  readonly wikiPath: string;
  readonly score: number;
}

export interface WikiQueryResult {
  readonly query: string;
  readonly nodes: readonly WikiSearchHit[];
  readonly cases: readonly SearchResult[];
}

export interface WikiLintIssue {
  readonly level: "error" | "warning";
  readonly message: string;
  readonly filePath: string;
}

export interface WikiLintResult {
  readonly checkedAt: string;
  readonly issueCount: number;
  readonly issues: readonly WikiLintIssue[];
}

export interface GraphNode {
  readonly id: string;
  readonly label: string;
  readonly type: "case" | "institution" | "year" | "disposition" | "keyword";
}

export interface GraphEdge {
  readonly from: string;
  readonly to: string;
  readonly type: "belongs_to" | "year" | "has_disposition" | "tagged";
}

export interface Graph {
  readonly generatedAt: string;
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
}

export interface QueryReinforceOptions {
  readonly query: string;
  readonly limit: number;
  readonly institution: string;
  readonly year: string;
  readonly disposition: string;
  readonly fullText: boolean;
  readonly minScore: number;
  readonly topic: string;
}

export interface QueryReinforceSummary {
  readonly query: string;
  readonly topicName: string;
  readonly searchLogPath: string;
  readonly topicWikiPath: string;
  readonly totalResults: number;
  readonly selectedResults: number;
  readonly newlyCaptured: number;
  readonly skippedDuplicates: number;
}

export interface CaptureEntry {
  readonly key: string;
  readonly recordId: string;
  readonly topicName: string;
  readonly query: string;
  readonly score: number;
  readonly capturedAt: string;
  readonly searchLogPath: string;
  readonly topicWikiPath: string;
}

export interface CaptureLog {
  readonly generatedAt: string;
  readonly captures: readonly CaptureEntry[];
}
