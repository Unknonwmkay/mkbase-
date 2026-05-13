import { readFile, writeFile } from "node:fs/promises";
import { sourceRoot } from "./config.ts";
import { findMarkdownFiles } from "./fs-utils.ts";
import { toHumanSourceUrl } from "./source-links.ts";

const DETAIL_API_PATTERN = /^-\s+상세 API:\s*(https?:\/\/[^\s]+)\s*$/m;
const HUMAN_SOURCE_PATTERN = /^-\s+원출처 링크:\s*(.*)$/m;

export interface EnrichRawSourceLinksOptions {
  readonly root: string;
  readonly limit: number | null;
  readonly institutions: readonly string[];
  readonly dryRun: boolean;
}

export interface EnrichRawSourceLinksSummary {
  readonly scannedFiles: number;
  readonly changedFiles: number;
  readonly convertibleFiles: number;
  readonly dryRun: boolean;
}

export async function enrichRawSourceLinks(
  options: EnrichRawSourceLinksOptions = {
    root: sourceRoot(),
    limit: null,
    institutions: [],
    dryRun: false,
  },
): Promise<EnrichRawSourceLinksSummary> {
  const files = await findMarkdownFiles(options.root, options.limit, options.institutions);
  let changedFiles = 0;
  let convertibleFiles = 0;

  for (const file of files) {
    const content = await readFile(file, "utf8");
    const enriched = enrichHumanSourceUrlContent(content);
    if (enriched === content) {
      continue;
    }

    convertibleFiles += 1;
    changedFiles += 1;
    if (!options.dryRun) {
      await writeFile(file, enriched, "utf8");
    }
  }

  return {
    scannedFiles: files.length,
    changedFiles,
    convertibleFiles,
    dryRun: options.dryRun,
  };
}

export function enrichHumanSourceUrlContent(content: string): string {
  const detailApi = content.match(DETAIL_API_PATTERN)?.[1]?.trim() || "";
  if (!detailApi) {
    return content;
  }

  const humanUrl = toHumanSourceUrl(detailApi);
  if (!humanUrl || humanUrl === detailApi) {
    return content;
  }

  if (HUMAN_SOURCE_PATTERN.test(content)) {
    return content.replace(HUMAN_SOURCE_PATTERN, `- 원출처 링크: ${humanUrl}`);
  }

  return content.replace(DETAIL_API_PATTERN, (line) => `${line}\n- 원출처 링크: ${humanUrl}`);
}

export function formatEnrichRawSourceLinksSummary(summary: EnrichRawSourceLinksSummary): string {
  const mode = summary.dryRun ? "사전 점검" : "적용";
  return [
    `Raw 원출처 링크 ${mode} 완료`,
    `- 검사 파일: ${summary.scannedFiles}개`,
    `- 변환 가능 파일: ${summary.convertibleFiles}개`,
    `- 변경 파일: ${summary.changedFiles}개`,
  ].join("\n");
}
