import { createHash } from "node:crypto";
import { basename, isAbsolute, relative } from "node:path";
import { readFile } from "node:fs/promises";
import type { AuditRecord, Frontmatter, FrontmatterValue } from "./types.ts";
import { toHumanSourceUrl } from "./source-links.ts";
import { extractFileText, TEXT_MISSING_MARKER } from "./body-text.ts";
import { isMeaningfulSearchTerm } from "./search-term-filter.ts";

const KEYWORD_SOURCE_FIELDS = [
  "title",
  "institution",
  "auditType",
  "auditField",
  "disposition",
  "issueTitle",
  "fileName",
] as const;

export async function parseAuditMarkdown(path: string, sourceRoot: string, githubBaseUrl: string): Promise<AuditRecord> {
  const markdown = await readFile(path, "utf8");
  const frontmatter = parseFrontmatter(markdown);
  const relativePath = relative(sourceRoot, path);
  const title = fieldAsString(frontmatter, "title") || heading(markdown) || basename(path, ".md");
  const institution = fieldAsString(frontmatter, "institution") || firstPathSegment(relativePath);
  const year = fieldAsString(frontmatter, "plan_year") || firstYear(basename(path)) || "";
  const source = fieldAsString(frontmatter, "source") || extractBullet(markdown, "원천");
  const auditType = extractBullet(markdown, "감사 유형") || extractBullet(markdown, "감사 분야");
  const auditField = extractBullet(markdown, "감사 분야");
  const disposition = extractBullet(markdown, "처분");
  const issueTitle = extractIssueTitle(markdown);
  const sourceUrl = extractSourceUrl(markdown);
  const fileName = fieldAsString(frontmatter, "file_name") || extractBullet(markdown, "업로드 파일명") || basename(path);
  const repositoryPath = repositoryRelativePath(path, relativePath);
  const githubUrl = githubFileUrl(githubBaseUrl, repositoryPath);
  const baseRecord = {
    id: stableId(relativePath),
    title,
    institution,
    year,
    source,
    auditType,
    auditField,
    disposition,
    issueTitle,
    sourceUrl,
    githubUrl,
    markdownPath: repositoryPath,
    relativePath,
    fileName,
    hasFileText: hasExtractedFileText(markdown),
    localDeepSearchGuide: `로컬 전문 검색: npm run search -- "${title}"`,
    auditStartDate: extractBullet(markdown, "감사 기간").split(" ~ ")[0] || "",
    auditEndDate: extractBullet(markdown, "감사 기간").split(" ~ ")[1] || "",
    registeredDate: extractBullet(markdown, "등록일"),
  };

  return {
    ...baseRecord,
    keywords: extractKeywords(baseRecord),
  };
}

export function hasExtractedFileText(markdown: string): boolean {
  const fileText = extractFileText(markdown);
  return fileText.length > 0 && fileText !== TEXT_MISSING_MARKER;
}

export function parseFrontmatter(markdown: string): Frontmatter {
  if (!markdown.startsWith("---\n")) {
    return {};
  }

  const end = markdown.indexOf("\n---", 4);
  if (end < 0) {
    return {};
  }

  const fields: Record<string, FrontmatterValue> = {};
  for (const line of markdown.slice(4, end).split("\n")) {
    const colon = line.indexOf(":");
    if (colon < 0) {
      continue;
    }

    const key = line.slice(0, colon).trim();
    const raw = line.slice(colon + 1).trim();
    fields[key] = parseFrontmatterValue(raw);
  }

  return fields;
}

export function extractKeywords(record: Omit<AuditRecord, "keywords">): string[] {
  const source = KEYWORD_SOURCE_FIELDS.map((field) => record[field]).join(" ");
  const tokens = source
    .replace(/[()[\]{}"'`~!@#$%^&*=+|\\:;,.<>/?·ㆍ]/g, " ")
    .split(/\s+|_/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2)
    .filter(isMeaningfulSearchTerm);

  const seen = new Set<string>();
  const result: string[] = [];
  for (const token of tokens) {
    if (seen.has(token)) {
      continue;
    }
    seen.add(token);
    result.push(token);
    if (result.length >= 12) {
      break;
    }
  }
  return result;
}

function parseFrontmatterValue(raw: string): FrontmatterValue {
  if (raw === "true") {
    return true;
  }
  if (raw === "false") {
    return false;
  }
  if (raw === "null") {
    return null;
  }
  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    return Number(raw);
  }
  return raw.replace(/^"(.*)"$/, "$1");
}

function fieldAsString(frontmatter: Frontmatter, key: string): string {
  const value = frontmatter[key];
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return "";
}

function heading(markdown: string): string {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim() || "";
}

function extractBullet(markdown: string, label: string): string {
  const escaped = escapeRegex(label);
  const match = markdown.match(new RegExp(`^-\\s+${escaped}:\\s*(.+)$`, "m"));
  return match?.[1]?.trim() || "";
}

function extractIssueTitle(markdown: string): string {
  const connected = markdown.match(/^###\s+\d+\.\s+(.+)$/m);
  if (connected?.[1]) {
    return connected[1].trim();
  }

  const titleLine = markdown.match(/^제목\s*\n(.+)$/m);
  if (titleLine?.[1]) {
    return titleLine[1].trim();
  }

  return "";
}

function extractSourceUrl(markdown: string): string {
  const humanSource = extractBullet(markdown, "원출처 링크");
  if (humanSource) {
    return toHumanSourceUrl(humanSource);
  }

  const detailApi = extractBullet(markdown, "상세 API");
  if (detailApi) {
    return toHumanSourceUrl(detailApi);
  }

  const url = markdown.match(/https?:\/\/[^\s)]+/);
  return url?.[0] ? toHumanSourceUrl(url[0]) : "";
}

function firstPathSegment(relativePath: string): string {
  return relativePath.split(/[\\/]/)[0] || "";
}

function firstYear(value: string): string {
  return value.match(/\b(20\d{2})\b/)?.[1] || "";
}

function githubFileUrl(githubBaseUrl: string, relativePath: string): string {
  if (!githubBaseUrl) {
    return "";
  }
  return `${githubBaseUrl}/${encodePath(relativePath)}`;
}

function repositoryRelativePath(path: string, fallbackPath: string): string {
  const relativeToWorkspace = relative(process.cwd(), path);
  if (!relativeToWorkspace.startsWith("..") && !isAbsolute(relativeToWorkspace)) {
    return relativeToWorkspace;
  }
  return fallbackPath;
}

function encodePath(path: string): string {
  return path
    .split(/[\\/]/)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function stableId(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
