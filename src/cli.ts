import { sourceRoot, githubBaseUrl, SEARCH_INDEX_LEGACY_PATH, SEARCH_INDEX_MANIFEST_PATH } from "./config.ts";
import { ingest, reinforceFromIndex } from "./ingest.ts";
import { search, formatResults } from "./search.ts";
import { pathExists } from "./fs-utils.ts";
import { reinforceQuery, formatQueryReinforceSummary } from "./query-reinforce.ts";
import { sanitizeRawMarkdownPaths } from "./sanitize-paths.ts";
import { readSearchIndex } from "./search-index.ts";
import { checkShareReadiness, formatShareCheckResult } from "./share-check.ts";
import { compileWikiFromIndex, expandWikiFromIndex, formatWikiExpandResult, formatWikiLintResult, formatWikiQueryResult, lintWiki, wikiQuery } from "./wiki.ts";
import { formatKeywordQuality, formatMetadataQuality, writeQualityReport } from "./quality.ts";
import { checkLlmReadiness, formatLlmCheckResult } from "./llm-check.ts";
import { enrichRawSourceLinks, formatEnrichRawSourceLinksSummary } from "./raw-source-links.ts";
import { formatMissingTextRawSummary, removeMissingTextRawFiles } from "./missing-text-raw.ts";
import type { CommandName } from "./types.ts";

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  switch (command as CommandName | undefined) {
    case "ingest":
      await runIngest(args);
      return;
    case "search":
      await runSearch(args);
      return;
    case "reinforce":
      await runReinforce();
      return;
    case "reinforce:query":
      await runReinforceQuery(args);
      return;
    case "wiki:compile":
      await runWikiCompile();
      return;
    case "wiki:expand":
      await runWikiExpand();
      return;
    case "wiki:query":
      await runWikiQuery(args);
      return;
    case "wiki:lint":
      await runWikiLint();
      return;
    case "quality:metadata":
      await runMetadataQuality();
      return;
    case "quality:keywords":
      await runKeywordQuality();
      return;
    case "check":
      await runCheck();
      return;
    case "check:share":
      await runShareCheck();
      return;
    case "llm:check":
      await runLlmCheck();
      return;
    case "sanitize:paths":
      await runSanitizePaths();
      return;
    case "raw:source-links":
      await runRawSourceLinks(args);
      return;
    case "raw:missing-text":
      await runRawMissingText(args);
      return;
    default:
      printHelp();
  }
}

async function runIngest(args: readonly string[]): Promise<void> {
  const limit = readNumberOption(args, "--limit");
  const institutions = readStringOption(args, "--institutions")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  const index = await ingest({
    sourceRoot: readStringOption(args, "--source-root") || sourceRoot(),
    githubBaseUrl: readStringOption(args, "--github-base-url") || githubBaseUrl(),
    limit,
    institutions,
  });
  console.log(`인덱싱 완료: ${index.recordCount}건`);
}

async function runSearch(args: readonly string[]): Promise<void> {
  const query = args.find((arg) => !arg.startsWith("--")) || "";
  if (!query) {
    throw new Error('검색어가 필요합니다. 예: npm run search -- "인장관리"');
  }

  const json = args.includes("--json");
  const results = await search({
    query,
    limit: readNumberOption(args, "--limit") ?? 20,
    institution: readStringOption(args, "--institution"),
    year: readStringOption(args, "--year"),
    disposition: readStringOption(args, "--disposition"),
    json,
    fullText: args.includes("--full-text"),
  });

  if (json) {
    if (args.includes("--reinforce") || args.includes("--capture")) {
      const summary = await reinforceQuery(reinforceOptions(args, query));
      console.log(JSON.stringify({ results, reinforce: summary }, null, 2));
      return;
    }
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  console.log(formatResults(results));
  if (shouldReinforceSearch(args, json)) {
    const summary = await reinforceQuery(reinforceOptions(args, query));
    console.log(formatQueryReinforceSummary(summary));
  }
}

async function runReinforce(): Promise<void> {
  const index = await readSearchIndex();
  await reinforceFromIndex(index);
  console.log("Wiki/Graph/Policy 갱신 완료");
}

async function runWikiCompile(): Promise<void> {
  const index = await readSearchIndex();
  const wikiIndex = await compileWikiFromIndex(index);
  console.log(`Wiki 컴파일 완료: 노드 ${wikiIndex.nodes.length}개, 연결 ${wikiIndex.edges.length}개`);
}

async function runWikiExpand(): Promise<void> {
  const index = await readSearchIndex();
  const result = await expandWikiFromIndex(index);
  console.log(formatWikiExpandResult(result));
}

async function runWikiQuery(args: readonly string[]): Promise<void> {
  const query = args.find((arg) => !arg.startsWith("--")) || "";
  if (!query) {
    throw new Error('검색어가 필요합니다. 예: npm run wiki:query -- "개인정보 위탁관리"');
  }
  const result = await wikiQuery(query, readNumberOption(args, "--limit") ?? 10);
  console.log(formatWikiQueryResult(result));
}

async function runWikiLint(): Promise<void> {
  const result = await lintWiki();
  console.log(formatWikiLintResult(result));
  if (result.issues.some((issue) => issue.level === "error")) {
    process.exitCode = 1;
  }
}

async function runReinforceQuery(args: readonly string[]): Promise<void> {
  const query = args.find((arg) => !arg.startsWith("--")) || "";
  if (!query) {
    throw new Error('검색어가 필요합니다. 예: npm run reinforce:query -- "정보보안"');
  }
  const summary = await reinforceQuery(reinforceOptions(args, query));
  console.log(formatQueryReinforceSummary(summary));
}

async function runCheck(): Promise<void> {
  const exists = await pathExists(SEARCH_INDEX_MANIFEST_PATH) || await pathExists(SEARCH_INDEX_LEGACY_PATH);
  console.log(`검색 인덱스: ${exists ? "있음" : "없음"}`);
  console.log(`원본 루트: ${sourceRoot()}`);
}

async function runShareCheck(): Promise<void> {
  const result = await checkShareReadiness();
  console.log(formatShareCheckResult(result));
  if (result.issues.length > 0) {
    process.exitCode = 1;
  }
}

async function runLlmCheck(): Promise<void> {
  const result = await checkLlmReadiness();
  console.log(formatLlmCheckResult(result));
  if (result.issues.length > 0) {
    process.exitCode = 1;
  }
}

async function runSanitizePaths(): Promise<void> {
  const summary = await sanitizeRawMarkdownPaths(sourceRoot());
  console.log(`Raw Markdown 경로 정리 완료: ${summary.changedFiles}/${summary.scannedFiles}개 파일 변경`);
}

async function runRawSourceLinks(args: readonly string[]): Promise<void> {
  const institutions = readStringOption(args, "--institutions")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  const summary = await enrichRawSourceLinks({
    root: readStringOption(args, "--source-root") || sourceRoot(),
    limit: readNumberOption(args, "--limit"),
    institutions,
    dryRun: args.includes("--dry-run"),
  });
  console.log(formatEnrichRawSourceLinksSummary(summary));
}

async function runRawMissingText(args: readonly string[]): Promise<void> {
  const institutions = readStringOption(args, "--institutions")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  const summary = await removeMissingTextRawFiles({
    root: readStringOption(args, "--source-root") || sourceRoot(),
    limit: readNumberOption(args, "--limit"),
    institutions,
    dryRun: args.includes("--dry-run"),
  });
  console.log(formatMissingTextRawSummary(summary));
}

async function runMetadataQuality(): Promise<void> {
  const index = await readSearchIndex();
  const report = await writeQualityReport(index);
  console.log(formatMetadataQuality(report));
}

async function runKeywordQuality(): Promise<void> {
  const index = await readSearchIndex();
  const report = await writeQualityReport(index);
  console.log(formatKeywordQuality(report));
}

function printHelp(): void {
  console.log(`감사사례 지식베이스 CLI

명령:
  npm run ingest -- [--limit 100] [--institutions 한국철도공사,한국수자원공사]
  npm run search -- "검색어" [--limit 20] [--institution 기관명] [--year 2024] [--full-text] [--no-reinforce]
  npm run search -- "검색어" -- --topic IT_감사사례 [--min-score 10]
  npm run reinforce
  npm run reinforce:query -- "검색어" [--topic IT_감사사례] [--min-score 10]
  npm run wiki:compile
  npm run wiki:expand
  npm run wiki:query -- "검색어" [--limit 10]
  npm run wiki:lint
  npm run quality:metadata
  npm run quality:keywords
  npm run check
  npm run check:share
  npm run llm:check
  npm run sanitize:paths
  npm run raw:source-links -- [--dry-run] [--limit 100] [--institutions 한국철도공사,한국수자원공사]
  npm run raw:missing-text -- [--dry-run] [--limit 100] [--institutions 한국철도공사,한국수자원공사]
`);
}

function shouldReinforceSearch(args: readonly string[], json: boolean): boolean {
  if (args.includes("--no-reinforce") || args.includes("--no-capture")) {
    return false;
  }
  if (json) {
    return args.includes("--reinforce") || args.includes("--capture");
  }
  return true;
}

function reinforceOptions(args: readonly string[], query: string) {
  return {
    query,
    limit: readNumberOption(args, "--limit") ?? 20,
    institution: readStringOption(args, "--institution"),
    year: readStringOption(args, "--year"),
    disposition: readStringOption(args, "--disposition"),
    fullText: args.includes("--full-text"),
    minScore: readNumberOption(args, "--min-score") ?? 10,
    topic: readStringOption(args, "--topic"),
  };
}

function readStringOption(args: readonly string[], name: string): string {
  const index = args.indexOf(name);
  if (index < 0) {
    return "";
  }
  return args[index + 1] || "";
}

function readNumberOption(args: readonly string[], name: string): number | null {
  const raw = readStringOption(args, name);
  if (!raw) {
    return null;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} 값은 양수여야 합니다.`);
  }
  return Math.floor(value);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
