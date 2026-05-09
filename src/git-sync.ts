import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { githubRemote } from "./config.ts";

const execFileAsync = promisify(execFile);
const GIT_OUTPUT_BUFFER_BYTES = 64 * 1024 * 1024;

export async function syncGit(): Promise<string> {
  const messages: string[] = [];
  const inside = await gitOk(["rev-parse", "--is-inside-work-tree"]);
  if (!inside.ok) {
    await runGit(["init"]);
    await runGit(["checkout", "-B", "main"]);
    messages.push("git 저장소를 초기화했습니다.");
  }

  const remote = githubRemote();
  const hasOrigin = await gitOk(["remote", "get-url", "origin"]);
  if (!hasOrigin.ok && remote) {
    await runGit(["remote", "add", "origin", remote]);
    messages.push("origin remote를 추가했습니다.");
  }

  await runGit(["add", "."]);
  const hasNoStagedChanges = await gitOk(["diff", "--cached", "--quiet"]);
  if (hasNoStagedChanges.ok) {
    messages.push("커밋할 변경사항이 없습니다.");
    await pushIfPossible(messages);
    return messages.join("\n");
  }

  const summary = `audit-kb sync ${new Date().toISOString()}`;
  await runGit(["commit", "--quiet", "-m", `[P-Reinforce] ${summary}`]);
  messages.push("변경사항을 커밋했습니다.");

  await pushIfPossible(messages);
  return messages.join("\n");
}

async function pushIfPossible(messages: string[]): Promise<void> {
  const canPush = await gitOk(["remote", "get-url", "origin"]);
  if (canPush.ok) {
    await runGit(["push", "--quiet", "-u", "origin", "main"]);
    messages.push("origin/main으로 푸시했습니다.");
  } else {
    messages.push("origin remote가 없어 push는 건너뛰었습니다.");
  }
}

async function gitOk(args: readonly string[]): Promise<{ readonly ok: boolean; readonly stdout: string }> {
  try {
    const result = await runGit(args);
    return { ok: true, stdout: result.stdout };
  } catch {
    return { ok: false, stdout: "" };
  }
}

async function runGit(args: readonly string[]): Promise<{ readonly stdout: string; readonly stderr: string }> {
  const result = await execFileAsync("git", [...args], {
    encoding: "utf8",
    maxBuffer: GIT_OUTPUT_BUFFER_BYTES,
  });
  return {
    stdout: result.stdout,
    stderr: result.stderr,
  };
}
