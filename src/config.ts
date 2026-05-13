import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

export const RAW_DIR = "00_Raw";
export const WIKI_DIR = "10_Wiki";
export const META_DIR = "20_Meta";

export const RAW_MARKDOWN_DIR = join(RAW_DIR, "MD_건별_신규크롤링");

export const SEARCH_INDEX_LEGACY_PATH = join(META_DIR, "search-index.json");
export const SEARCH_INDEX_MANIFEST_PATH = join(META_DIR, "search-index.manifest.json");
export const SEARCH_INDEX_SHARD_DIR = join(META_DIR, "search-index");
export const SEARCH_INDEX_SHARD_MAX_BYTES = 40 * 1024 * 1024;
export const GRAPH_PATH = join(META_DIR, "Graph.json");
export const META_INDEX_PATH = join(META_DIR, "Index.md");
export const POLICY_PATH = join(META_DIR, "Policy.md");
export const CAPTURE_LOG_PATH = join(META_DIR, "CaptureLog.json");
export const WIKI_INDEX_PATH = join(META_DIR, "wiki-index.json");
export const RAW_MANIFEST_PATH = join(RAW_DIR, "manifest.json");
export const QUALITY_REPORT_JSON_PATH = join(META_DIR, "QualityReport.json");
export const QUALITY_REPORT_MD_PATH = join(META_DIR, "QualityReport.md");
export const WIKI_EXPAND_REPORT_JSON_PATH = join(META_DIR, "WikiExpandReport.json");
export const WIKI_EXPAND_REPORT_MD_PATH = join(META_DIR, "WikiExpandReport.md");
export const MISSING_TEXT_RAW_REPORT_JSON_PATH = join(META_DIR, "MissingTextRawReport.json");
export const MISSING_TEXT_RAW_REPORT_MD_PATH = join(META_DIR, "MissingTextRawReport.md");

export function sourceRoot(): string {
  const configured = process.env["AUDIT_KB_SOURCE_ROOT"];
  if (configured) {
    return configured;
  }
  if (existsSync(RAW_MARKDOWN_DIR)) {
    return resolve(RAW_MARKDOWN_DIR);
  }
  return resolve(RAW_MARKDOWN_DIR);
}

export function githubBaseUrl(): string {
  return (process.env["AUDIT_KB_GITHUB_BASE_URL"] || "").replace(/\/$/, "");
}
