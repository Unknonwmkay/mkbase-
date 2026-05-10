import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";
import { sourceRoot } from "./config.ts";
import { findMarkdownFiles } from "./fs-utils.ts";

export interface SanitizePathsSummary {
  readonly scannedFiles: number;
  readonly changedFiles: number;
}

export async function sanitizeRawMarkdownPaths(root = sourceRoot()): Promise<SanitizePathsSummary> {
  const files = await findMarkdownFiles(root, null, []);
  let changedFiles = 0;

  for (const file of files) {
    const content = await readFile(file, "utf8");
    const sanitized = sanitizeMarkdownPathContent(content);
    if (sanitized === content) {
      continue;
    }
    await writeFile(file, sanitized, "utf8");
    changedFiles += 1;
  }

  return {
    scannedFiles: files.length,
    changedFiles,
  };
}

export function sanitizeMarkdownPathContent(content: string): string {
  return content
    .replace(/^(local_file:\s*")([^"]+)(")$/gm, (_match, prefix: string, path: string, suffix: string) => {
      return `${prefix}${toShareRelativePath(path)}${suffix}`;
    })
    .replace(/^(-\s+로컬 파일:\s+`)([^`]+)(`)$/gm, (_match, prefix: string, path: string, suffix: string) => {
      return `${prefix}${toShareRelativePath(path)}${suffix}`;
    });
}

function toShareRelativePath(path: string): string {
  if (!isAbsolute(path)) {
    return path;
  }

  const workspaceRelativePath = relative(process.cwd(), path);
  if (!workspaceRelativePath.startsWith("..") && !isAbsolute(workspaceRelativePath)) {
    return workspaceRelativePath;
  }

  const segments = path.split("/").filter((segment) => segment.length > 0);
  if (segments[0] === "Volumes" && segments.length >= 4) {
    return segments.slice(3).join("/");
  }

  return path.replace(/^\/+/, "");
}
