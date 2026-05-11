import fs from "fs/promises";
import path from "path";
import { AppError } from "@/lib/errors";
import type { CodeFile, CodeFileKind } from "../types/investigation";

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
  "out",
  "target",
  "__pycache__",
  ".pytest_cache",
  ".idea",
  ".vscode",
]);

const SOURCE_EXTENSIONS = new Set([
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
]);

const SUPPORT_FILE_NAMES = new Set([
  "readme.md",
  "package.json",
  "tsconfig.json",
  "next.config.js",
  "next.config.ts",
  "next.config.mjs",
  "pyproject.toml",
  "requirements.txt",
  "requirements-dev.txt",
  "go.mod",
  "cargo.toml",
  "pom.xml",
  "gemfile",
  "composer.json",
  "dockerfile",
  "docker-compose.yml",
  "docker-compose.yaml",
  ".env.example",
]);

const MAX_FILE_SIZE_BYTES = 200_000;
const MAX_TOTAL_FILES = 900;
const MAX_TOTAL_BYTES = 6_000_000;

function shouldSkipPath(filePath: string): boolean {
  const parts = filePath.split(path.sep);
  return parts.some((part) => IGNORED_DIRS.has(part));
}

function getFileKind(filePath: string): CodeFileKind | undefined {
  const ext = path.extname(filePath);
  const base = path.basename(filePath).toLowerCase();

  if (SOURCE_EXTENSIONS.has(ext)) {
    return "source";
  }

  if (SUPPORT_FILE_NAMES.has(base)) {
    return "support";
  }

  return undefined;
}

async function walk(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (shouldSkipPath(fullPath)) continue;

    if (entry.isDirectory()) {
      files.push(...(await walk(fullPath)));
    } else if (entry.isFile() && getFileKind(fullPath)) {
      files.push(fullPath);
    }
  }

  return files;
}

export async function readCodeFiles(repoPath: string): Promise<CodeFile[]> {
  const filePaths = await walk(repoPath);
  const sortedPaths = filePaths.sort((left, right) => {
    const leftKind = getFileKind(left) === "source" ? 0 : 1;
    const rightKind = getFileKind(right) === "source" ? 0 : 1;
    return leftKind - rightKind || left.localeCompare(right);
  });
  const codeFiles: CodeFile[] = [];
  let totalBytes = 0;

  for (const filePath of sortedPaths) {
    const stat = await fs.stat(filePath);

    if (stat.size > MAX_FILE_SIZE_BYTES) continue;
    if (codeFiles.length >= MAX_TOTAL_FILES) {
      throw new AppError(
        "Repository is too large to index safely. Try a smaller repository.",
        413,
        "REPOSITORY_TOO_LARGE",
      );
    }

    if (totalBytes + stat.size > MAX_TOTAL_BYTES) {
      throw new AppError(
        "Repository contains too much source content to index safely.",
        413,
        "REPOSITORY_TOO_LARGE",
      );
    }

    const content = await fs.readFile(filePath, "utf-8");
    const relativePath = path.relative(repoPath, filePath);
    const kind = getFileKind(filePath);

    if (!kind) continue;

    codeFiles.push({
      path: relativePath,
      content,
      totalLines: content.split("\n").length,
      totalBytes: Buffer.byteLength(content, "utf-8"),
      kind,
    });
    totalBytes += stat.size;
  }

  if (codeFiles.length === 0) {
    throw new AppError(
      "No supported source files were found in this repository.",
      400,
      "NO_SUPPORTED_FILES",
    );
  }

  return codeFiles;
}