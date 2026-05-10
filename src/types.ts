export type CommandName =
  | "ingest"
  | "search"
  | "reinforce"
  | "reinforce:query"
  | "notion:sync"
  | "check"
  | "check:share"
  | "sanitize:paths";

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
