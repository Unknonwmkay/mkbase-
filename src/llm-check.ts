import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const REQUIRED_LLM_PATHS = [
  "README.md",
  "10_Wiki",
  "20_Meta/wiki-index.json",
  "20_Meta/search-index",
  "20_Meta/search-index.manifest.json",
] as const;

const PRIVATE_OR_PERSONAL_PATHS = [
  "90_Operator_Private",
  "10_Wiki/검색기록",
  "10_Wiki/주제",
  "20_Meta/CaptureLog.json",
] as const;

export interface LlmCheckIssue {
  readonly filePath: string;
  readonly reason: string;
}

export interface LlmCheckResult {
  readonly checkedAt: string;
  readonly requiredPathCount: number;
  readonly issues: readonly LlmCheckIssue[];
}

export async function checkLlmReadiness(): Promise<LlmCheckResult> {
  const issues: LlmCheckIssue[] = [];

  for (const filePath of REQUIRED_LLM_PATHS) {
    if (!await pathExists(filePath)) {
      issues.push({
        filePath,
        reason: "ChatGPT 연결 검색에 필요한 경로가 없습니다",
      });
    }
  }

  const trackedPrivatePaths = await gitTrackedPaths(PRIVATE_OR_PERSONAL_PATHS);
  for (const filePath of trackedPrivatePaths) {
    issues.push({
      filePath,
      reason: "ChatGPT 연결 공유 대상에서 제외해야 하는 개인/운영자 경로가 Git 추적 대상입니다",
    });
  }

  return {
    checkedAt: new Date().toISOString(),
    requiredPathCount: REQUIRED_LLM_PATHS.length,
    issues,
  };
}

export function formatLlmCheckResult(result: LlmCheckResult): string {
  if (result.issues.length === 0) {
    return [
      "ChatGPT 연결 점검 통과",
      `- 점검 시각: ${result.checkedAt}`,
      `- 필수 경로: ${result.requiredPathCount}개`,
      "- 발견 이슈: 0개",
    ].join("\n");
  }

  const lines = [
    "ChatGPT 연결 점검 실패",
    `- 점검 시각: ${result.checkedAt}`,
    `- 필수 경로: ${result.requiredPathCount}개`,
    `- 발견 이슈: ${result.issues.length}개`,
  ];

  for (const issue of result.issues.slice(0, 50)) {
    lines.push(`- ${issue.filePath} - ${issue.reason}`);
  }
  if (result.issues.length > 50) {
    lines.push(`- 추가 이슈 ${result.issues.length - 50}개는 생략했습니다.`);
  }
  return lines.join("\n");
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

async function gitTrackedPaths(paths: readonly string[]): Promise<string[]> {
  try {
    const { stdout } = await execFileAsync("git", ["ls-files", "--", ...paths]);
    return stdout
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch {
    return [];
  }
}
