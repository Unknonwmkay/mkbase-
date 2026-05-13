import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { extname, join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const TEXT_EXTENSIONS = new Set([
  "",
  ".csv",
  ".example",
  ".gitignore",
  ".json",
  ".md",
  ".ts",
  ".tsx",
  ".yaml",
  ".yml",
]);

const PERSONAL_PATHS = ["10_Wiki/검색기록", "10_Wiki/주제", "20_Meta/CaptureLog.json"] as const;
const PRIVATE_VOLUME_PATTERN = "/Volumes" + "/P31";
const PERSONAL_GITHUB_PATTERN = "github.com/" + "yourmymu";
const ALLOWED_SHARED_REPO_URL = "https://github.com/" + "yourmymu/audit-case-knowledge-base/blob/main/";

const SHARED_AUTOMATION_PATTERNS = [
  "AUDIT_KB" + "_GITHUB_REMOTE",
  "git" + "-sync",
  "sync" + "Git",
  "npm run " + "sync",
  'case "' + 'sync"',
  "case '" + "sync'",
] as const;

export interface ShareCheckIssue {
  readonly filePath: string;
  readonly reason: string;
  readonly line: number | null;
}

export interface ShareCheckResult {
  readonly scannedFiles: number;
  readonly issues: readonly ShareCheckIssue[];
}

export async function checkShareReadiness(): Promise<ShareCheckResult> {
  const files = await sharedFiles();
  const issues: ShareCheckIssue[] = [];

  issues.push(...await trackedPersonalIssues());

  for (const file of files) {
    if (!isTextFile(file)) {
      continue;
    }

    const content = await readFile(file, "utf8");
    issues.push(...findPatternIssues(file, content, PRIVATE_VOLUME_PATTERN, "공유 금지 로컬 절대경로"));
    issues.push(...findPersonalGithubIssues(file, content));

    if (!file.startsWith("00_Raw/")) {
      for (const pattern of SHARED_AUTOMATION_PATTERNS) {
        issues.push(...findPatternIssues(file, content, pattern, "공유용 자동 GitHub 업로드 흔적"));
      }
    }
  }

  return {
    scannedFiles: files.length,
    issues,
  };
}

export function formatShareCheckResult(result: ShareCheckResult): string {
  if (result.issues.length === 0) {
    return [`공유 전 점검 통과`, `- 검사 파일: ${result.scannedFiles}개`, `- 발견 이슈: 0개`].join("\n");
  }

  const lines = [`공유 전 점검 실패`, `- 검사 파일: ${result.scannedFiles}개`, `- 발견 이슈: ${result.issues.length}개`];
  for (const issue of result.issues.slice(0, 50)) {
    const line = issue.line === null ? "" : `:${issue.line}`;
    lines.push(`- ${issue.filePath}${line} - ${issue.reason}`);
  }
  if (result.issues.length > 50) {
    lines.push(`- 추가 이슈 ${result.issues.length - 50}개는 생략했습니다.`);
  }
  return lines.join("\n");
}

async function sharedFiles(): Promise<string[]> {
  const gitFiles = await gitLsFiles(["--cached", "--others", "--exclude-standard"], []);
  if (gitFiles.length > 0) {
    return gitFiles;
  }
  return walk(".");
}

async function trackedPersonalIssues(): Promise<ShareCheckIssue[]> {
  const tracked = await gitLsFiles([], [...PERSONAL_PATHS]);
  return tracked.map((filePath) => ({
    filePath,
    reason: "개인 검색기록/주제 파일이 Git 추적 대상입니다",
    line: null,
  }));
}

async function gitLsFiles(args: readonly string[], paths: readonly string[]): Promise<string[]> {
  try {
    const pathArgs = paths.length > 0 ? ["--", ...paths] : [];
    const { stdout } = await execFileAsync("git", ["ls-files", ...args, ...pathArgs]);
    return stdout
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch {
    return [];
  }
}

async function walk(dir: string): Promise<string[]> {
  const ignored = new Set([".git", "node_modules", "90_Operator_Private", "10_Wiki/검색기록", "10_Wiki/주제"]);
  const files: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const path = dir === "." ? entry.name : join(dir, entry.name);
    if (ignored.has(path)) {
      continue;
    }
    if (entry.isDirectory()) {
      files.push(...await walk(path));
      continue;
    }
    if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

function isTextFile(path: string): boolean {
  return TEXT_EXTENSIONS.has(extname(path));
}

function findPatternIssues(filePath: string, content: string, pattern: string, reason: string): ShareCheckIssue[] {
  const issues: ShareCheckIssue[] = [];
  const lines = content.split("\n");
  for (const [index, line] of lines.entries()) {
    if (line.includes(pattern)) {
      issues.push({
        filePath,
        reason,
        line: index + 1,
      });
    }
  }
  return issues;
}

function findPersonalGithubIssues(filePath: string, content: string): ShareCheckIssue[] {
  const issues: ShareCheckIssue[] = [];
  const lines = content.split("\n");
  for (const [index, line] of lines.entries()) {
    const lineForCheck = filePath === "README.md" ? line.replaceAll(ALLOWED_SHARED_REPO_URL, "") : line;
    if (lineForCheck.includes(PERSONAL_GITHUB_PATTERN)) {
      issues.push({
        filePath,
        reason: "개인 GitHub 주소",
        line: index + 1,
      });
    }
  }
  return issues;
}
