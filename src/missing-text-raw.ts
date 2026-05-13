import { readFile, unlink } from "node:fs/promises";
import { MISSING_TEXT_RAW_REPORT_JSON_PATH, MISSING_TEXT_RAW_REPORT_MD_PATH, githubBaseUrl, sourceRoot } from "./config.ts";
import { findMarkdownFiles, writeJson, writeText } from "./fs-utils.ts";
import { hasExtractedFileText, parseAuditMarkdown } from "./markdown.ts";

export interface MissingTextRawOptions {
  readonly root: string;
  readonly limit: number | null;
  readonly institutions: readonly string[];
  readonly dryRun: boolean;
}

export interface MissingTextRawEntry {
  readonly id: string;
  readonly title: string;
  readonly institution: string;
  readonly year: string;
  readonly disposition: string;
  readonly auditType: string;
  readonly sourceUrl: string;
  readonly markdownPath: string;
}

export interface MissingTextRawSummary {
  readonly checkedAt: string;
  readonly scannedFiles: number;
  readonly targetFiles: number;
  readonly deletedFiles: number;
  readonly dryRun: boolean;
  readonly reportJsonPath: string;
  readonly reportMarkdownPath: string;
  readonly entries: readonly MissingTextRawEntry[];
}

interface MissingTextRawTarget {
  readonly filePath: string;
  readonly entry: MissingTextRawEntry;
}

export async function removeMissingTextRawFiles(
  options: MissingTextRawOptions = {
    root: sourceRoot(),
    limit: null,
    institutions: [],
    dryRun: true,
  },
): Promise<MissingTextRawSummary> {
  const files = await findMarkdownFiles(options.root, options.limit, options.institutions);
  const targets: MissingTextRawTarget[] = [];

  for (const file of files) {
    const content = await readFile(file, "utf8");
    if (!isMissingTextRawMarkdown(content)) {
      continue;
    }

    const record = await parseAuditMarkdown(file, options.root, githubBaseUrl());
    targets.push({
      filePath: file,
      entry: {
        id: record.id,
        title: record.title,
        institution: record.institution,
        year: record.year,
        disposition: record.disposition,
        auditType: record.auditType,
        sourceUrl: record.sourceUrl,
        markdownPath: record.markdownPath,
      },
    });
  }

  let deletedFiles = 0;
  if (!options.dryRun) {
    for (const target of targets) {
      await unlink(target.filePath);
      deletedFiles += 1;
    }
  }

  const summary: MissingTextRawSummary = {
    checkedAt: new Date().toISOString(),
    scannedFiles: files.length,
    targetFiles: targets.length,
    deletedFiles,
    dryRun: options.dryRun,
    reportJsonPath: MISSING_TEXT_RAW_REPORT_JSON_PATH,
    reportMarkdownPath: MISSING_TEXT_RAW_REPORT_MD_PATH,
    entries: targets.map((target) => target.entry),
  };

  await writeJson(MISSING_TEXT_RAW_REPORT_JSON_PATH, summary);
  await writeText(MISSING_TEXT_RAW_REPORT_MD_PATH, formatMissingTextRawReport(summary));
  return summary;
}

export function isMissingTextRawMarkdown(markdown: string): boolean {
  return !hasExtractedFileText(markdown);
}

export function formatMissingTextRawSummary(summary: MissingTextRawSummary): string {
  const mode = summary.dryRun ? "사전 점검" : "삭제";
  return [
    `텍스트 없는 Raw Markdown ${mode} 완료`,
    `- 검사 파일: ${summary.scannedFiles}개`,
    `- 삭제 대상: ${summary.targetFiles}개`,
    `- 삭제 파일: ${summary.deletedFiles}개`,
    `- JSON 보고서: ${summary.reportJsonPath}`,
    `- Markdown 보고서: ${summary.reportMarkdownPath}`,
  ].join("\n");
}

function formatMissingTextRawReport(summary: MissingTextRawSummary): string {
  const rows = summary.entries.map((entry, index) => [
    String(index + 1),
    escapeMarkdownTable(entry.institution),
    escapeMarkdownTable(entry.year),
    escapeMarkdownTable(entry.disposition || "-"),
    escapeMarkdownTable(entry.title),
    escapeMarkdownTable(entry.markdownPath),
    entry.sourceUrl ? `[열기](${entry.sourceUrl})` : "-",
  ]);

  return [
    "# 텍스트 없는 Raw Markdown 정리 보고서",
    "",
    `- 점검시각: ${summary.checkedAt}`,
    `- 모드: ${summary.dryRun ? "사전 점검" : "삭제"}`,
    `- 검사 파일: ${summary.scannedFiles}개`,
    `- 삭제 대상: ${summary.targetFiles}개`,
    `- 삭제 파일: ${summary.deletedFiles}개`,
    "",
    "## 대상 목록",
    "",
    "| No | 기관 | 연도 | 처분 | 제목 | 원본 Markdown | 원출처 |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row.join(" | ")} |`),
    "",
  ].join("\n");
}

function escapeMarkdownTable(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ").trim();
}
