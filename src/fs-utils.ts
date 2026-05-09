import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join, relative } from "node:path";

export async function ensureParentDir(filePath: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
}

export async function writeJson(filePath: string, value: unknown): Promise<void> {
  await ensureParentDir(filePath);
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function writeText(filePath: string, value: string): Promise<void> {
  await ensureParentDir(filePath);
  await writeFile(filePath, value, "utf8");
}

export async function readJson<T>(filePath: string): Promise<T> {
  const content = await readFile(filePath, "utf8");
  return JSON.parse(content) as T;
}

export async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

export async function findMarkdownFiles(root: string, limit: number | null, institutions: readonly string[]): Promise<string[]> {
  const results: string[] = [];
  const allowed = new Set(institutions.filter((item) => item.length > 0).map(normalizeName));

  async function walk(dir: string): Promise<void> {
    if (limit !== null && results.length >= limit) {
      return;
    }

    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (limit !== null && results.length >= limit) {
        return;
      }

      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        const rel = relative(root, fullPath);
        const topLevel = rel.split(/[\\/]/)[0] || "";
        if (allowed.size > 0 && rel === topLevel && !allowed.has(normalizeName(entry.name))) {
          continue;
        }
        await walk(fullPath);
        continue;
      }

      if (entry.isFile() && extname(entry.name).toLowerCase() === ".md" && entry.name !== "INDEX.md") {
        results.push(fullPath);
      }
    }
  }

  await walk(root);
  return results;
}

function normalizeName(value: string): string {
  return value.normalize("NFC").trim();
}
