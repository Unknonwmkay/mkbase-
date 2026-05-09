import { sourceRoot, githubBaseUrl, SEARCH_INDEX_PATH } from "./config.ts";
import { ingest, reinforceFromIndex } from "./ingest.ts";
import { search, formatResults } from "./search.ts";
import { readJson, pathExists } from "./fs-utils.ts";
import { notionSync } from "./notion.ts";
import { syncGit } from "./git-sync.ts";
import type { CommandName, SearchIndex } from "./types.ts";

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
    case "notion:sync":
      console.log(await notionSync());
      return;
    case "sync":
      console.log(await syncGit());
      return;
    case "check":
      await runCheck();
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
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  console.log(formatResults(results));
}

async function runReinforce(): Promise<void> {
  const index = await readJson<SearchIndex>(SEARCH_INDEX_PATH);
  await reinforceFromIndex(index);
  console.log("Wiki/Graph/Policy 갱신 완료");
}

async function runCheck(): Promise<void> {
  const exists = await pathExists(SEARCH_INDEX_PATH);
  console.log(`검색 인덱스: ${exists ? "있음" : "없음"}`);
  console.log(`원본 루트: ${sourceRoot()}`);
  console.log(`GitHub base URL: ${githubBaseUrl() || "미설정"}`);
}

function printHelp(): void {
  console.log(`감사사례 지식베이스 CLI

명령:
  npm run ingest -- [--limit 100] [--institutions 한국철도공사,한국수자원공사]
  npm run search -- "검색어" [--limit 20] [--institution 기관명] [--year 2024] [--full-text]
  npm run reinforce
  npm run notion:sync
  npm run sync
  npm run check
`);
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
