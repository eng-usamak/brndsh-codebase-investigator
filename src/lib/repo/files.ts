import fs from "fs/promises";
import path from "path";
import type { CodeFile } from "../types/investigation";

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  ".next",
  "dist",
  "build",
  "coverage",
  ".turbo",
  ".vercel",
  "vendor",
]);

const ALLOWED_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
  ".rb",
  ".go",
  ".java",
  ".cs",
  ".php",
  ".rs",
  ".json",
  ".md",
  ".yml",
  ".yaml",
  ".toml",
  ".env.example",
]);

const MAX_FILE_SIZE_BYTES = 200_000;

function shouldSkipPath(filePath: string): boolean {
  const parts = filePath.split(path.sep);
  return parts.some((part) => IGNORED_DIRS.has(part));
}

function isAllowedFile(filePath: string): boolean {
  const ext = path.extname(filePath);
  const base = path.basename(filePath);

  return ALLOWED_EXTENSIONS.has(ext) || ALLOWED_EXTENSIONS.has(base);
}

async function walk(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (shouldSkipPath(fullPath)) continue;

    if (entry.isDirectory()) {
      files.push(...(await walk(fullPath)));
    } else if (entry.isFile() && isAllowedFile(fullPath)) {
      files.push(fullPath);
    }
  }

  return files;
}

export async function readCodeFiles(repoPath: string): Promise<CodeFile[]> {
  const filePaths = await walk(repoPath);
  const codeFiles: CodeFile[] = [];

  for (const filePath of filePaths) {
    const stat = await fs.stat(filePath);

    if (stat.size > MAX_FILE_SIZE_BYTES) continue;

    const content = await fs.readFile(filePath, "utf-8");
    const relativePath = path.relative(repoPath, filePath);

    codeFiles.push({
      path: relativePath,
      content,
      totalLines: content.split("\n").length,
    });
  }

  return codeFiles;
}