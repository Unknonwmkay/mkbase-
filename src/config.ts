import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

export const RAW_DIR = "00_Raw";
export const WIKI_DIR = "10_Wiki";
export const META_DIR = "20_Meta";

export const RAW_MARKDOWN_DIR = join(RAW_DIR, "MD_건별_신규크롤링");

const EXTERNAL_SOURCE_ROOT =
  "/Volumes/P31 2TB/타사 감사사례/MD_건별_신규크롤링";

export const SEARCH_INDEX_PATH = join(META_DIR, "search-index.json");
export const GRAPH_PATH = join(META_DIR, "Graph.json");
export const META_INDEX_PATH = join(META_DIR, "Index.md");
export const POLICY_PATH = join(META_DIR, "Policy.md");
export const CAPTURE_LOG_PATH = join(META_DIR, "CaptureLog.json");
export const RAW_MANIFEST_PATH = join(RAW_DIR, "manifest.json");
export const NOTION_EXPORT_PATH = join(META_DIR, "notion-catalog.json");
export const NOTION_CSV_PATH = join(META_DIR, "notion-catalog.csv");

export function sourceRoot(): string {
  const configured = process.env["AUDIT_KB_SOURCE_ROOT"];
  if (configured) {
    return configured;
  }
  if (existsSync(RAW_MARKDOWN_DIR)) {
    return resolve(RAW_MARKDOWN_DIR);
  }
  return EXTERNAL_SOURCE_ROOT;
}

export function githubBaseUrl(): string {
  const configured = process.env["AUDIT_KB_GITHUB_BASE_URL"];
  if (configured) {
    return configured.replace(/\/$/, "");
  }
  return githubBlobBaseUrlFromRemote(gitOriginRemote());
}

export function githubRemote(): string {
  return process.env["AUDIT_KB_GITHUB_REMOTE"] || "";
}

export function notionDataSourceId(): string {
  return process.env["AUDIT_KB_NOTION_DATA_SOURCE_ID"] || "";
}

function gitOriginRemote(): string {
  try {
    return execFileSync("git", ["remote", "get-url", "origin"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function githubBlobBaseUrlFromRemote(remote: string): string {
  if (!remote) {
    return "";
  }

  const normalized = remote.replace(/\.git$/, "");
  const httpsMatch = normalized.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)$/);
  if (httpsMatch?.[1] && httpsMatch[2]) {
    return `https://github.com/${httpsMatch[1]}/${httpsMatch[2]}/blob/main`;
  }

  const sshMatch = normalized.match(/^git@github\.com:([^/]+)\/([^/]+)$/);
  if (sshMatch?.[1] && sshMatch[2]) {
    return `https://github.com/${sshMatch[1]}/${sshMatch[2]}/blob/main`;
  }

  const sshUrlMatch = normalized.match(/^ssh:\/\/git@github\.com\/([^/]+)\/([^/]+)$/);
  if (sshUrlMatch?.[1] && sshUrlMatch[2]) {
    return `https://github.com/${sshUrlMatch[1]}/${sshUrlMatch[2]}/blob/main`;
  }

  return "";
}
