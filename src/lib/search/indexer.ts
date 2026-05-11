import fs from "fs/promises";
import path from "path";
import { AppError } from "@/lib/errors";
import { normalizeGitHubUrl } from "@/lib/repo/clone";
import type {
  CodeFile,
  CodeSnippet,
  IngestIndexSummary,
  RepoInfo,
} from "@/lib/types/investigation";

type IndexedRepo = {
  repo: RepoInfo;
  files: CodeFile[];
};

type ScoredFile = {
  file: CodeFile;
  score: number;
  matchedTerms: string[];
  matchedTermCount: number;
};

const repoStore = new Map<string, IndexedRepo>();
const INDEX_ROOT = path.join(process.cwd(), "tmp", "indexed-repos");
const MANIFEST_PATH = path.join(INDEX_ROOT, "manifest.json");

type RepoManifest = {
  byNormalizedUrl: Record<string, string>;
};

const LOW_SIGNAL_PATH_PARTS = [
  "history",
  "changelog",
  "readme",
  "license",
  "contributing",
];

const TEST_PATH_PARTS = ["test", "tests", "__tests__", "spec", "specs"];

const SOURCE_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".rb",
  ".php",
  ".cs",
];

const STOP_WORDS = new Set([
  "how",
  "does",
  "this",
  "that",
  "where",
  "what",
  "when",
  "why",
  "are",
  "the",
  "and",
  "for",
  "with",
  "from",
  "repo",
  "library",
  "code",
  "work",
  "works",
  "handled",
]);

const SHORT_SIGNAL_TERMS = new Set([
  "db",
  "ui",
  "ux",
  "id",
  "ip",
  "fs",
  "io",
  "os",
  "ci",
  "cd",
  "qa",
  "s3",
  "sql",
  "jwt",
  "api",
  "url",
]);

const CONCEPT_HINTS: Record<string, string[]> = {
  request: ["request", "send", "session", "prepare", "adapter", "http"],
  requests: ["request", "send", "session", "prepare", "adapter", "http"],
  http: ["request", "send", "session", "adapter", "response"],
  send: ["send", "request", "session", "adapter"],
  sent: ["send", "request", "session", "adapter"],
  fetching: ["fetch", "request", "send", "load", "client"],
  fetch: ["fetch", "request", "send", "load", "client"],
  auth: ["auth", "authentication", "authorization", "token", "credential"],
  authentication: ["auth", "authentication", "authorization", "token", "credential"],
  error: ["error", "exception", "raise", "catch", "try"],
  errors: ["error", "exception", "raise", "catch", "try"],
  retry: ["retry", "retries", "backoff", "adapter"],
  retries: ["retry", "retries", "backoff", "adapter"],
  cache: ["cache", "cached", "store", "memo"],
  caching: ["cache", "cached", "store", "memo"],
  session: ["session", "client", "request", "send"],
  sessions: ["session", "client", "request", "send"],
};

async function ensureIndexRoot() {
  await fs.mkdir(INDEX_ROOT, { recursive: true });
}

function getRepoSnapshotPath(repoId: string) {
  return path.join(INDEX_ROOT, `${repoId}.json`);
}

async function readManifest(): Promise<RepoManifest> {
  try {
    const content = await fs.readFile(MANIFEST_PATH, "utf-8");
    const parsed = JSON.parse(content) as RepoManifest;
    return {
      byNormalizedUrl: parsed.byNormalizedUrl ?? {},
    };
  } catch {
    return {
      byNormalizedUrl: {},
    };
  }
}

async function writeManifest(manifest: RepoManifest) {
  await ensureIndexRoot();
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
}

function summarizeFiles(
  files: CodeFile[],
  reusedExistingIndex: boolean,
): IngestIndexSummary {
  return {
    fileCount: files.length,
    totalLines: files.reduce((sum, file) => sum + file.totalLines, 0),
    totalBytes: files.reduce((sum, file) => sum + file.totalBytes, 0),
    reusedExistingIndex,
  };
}

export async function saveIndexedRepo(repo: RepoInfo, files: CodeFile[]) {
  await ensureIndexRoot();
  repoStore.set(repo.id, { repo, files });

  const snapshotPath = getRepoSnapshotPath(repo.id);
  await fs.writeFile(snapshotPath, JSON.stringify({ repo, files }));

  const manifest = await readManifest();
  manifest.byNormalizedUrl[repo.normalizedUrl] = repo.id;
  await writeManifest(manifest);
}

export async function getIndexedRepo(
  repoId: string,
): Promise<IndexedRepo | undefined> {
  const cached = repoStore.get(repoId);
  if (cached) return cached;

  try {
    const content = await fs.readFile(getRepoSnapshotPath(repoId), "utf-8");
    const parsed = JSON.parse(content) as IndexedRepo;
    repoStore.set(repoId, parsed);
    return parsed;
  } catch {
    return undefined;
  }
}

export async function findIndexedRepoByUrl(
  repoUrl: string,
): Promise<(IndexedRepo & { index: IngestIndexSummary }) | undefined> {
  const manifest = await readManifest();
  const normalizedUrl = normalizeGitHubUrl(repoUrl);
  const repoId = manifest.byNormalizedUrl[normalizedUrl];

  if (!repoId) {
    return undefined;
  }

  const indexedRepo = await getIndexedRepo(repoId);
  if (!indexedRepo) {
    delete manifest.byNormalizedUrl[normalizedUrl];
    await writeManifest(manifest);
    return undefined;
  }

  return {
    ...indexedRepo,
    index: summarizeFiles(indexedRepo.files, true),
  };
}

export function getIndexSummary(
  files: CodeFile[],
  reusedExistingIndex = false,
): IngestIndexSummary {
  return summarizeFiles(files, reusedExistingIndex);
}

function normalize(value: string): string {
  return value.toLowerCase();
}

function tokenize(query: string): string[] {
  const normalizedQuery = normalize(query)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_/\\.-]+/g, " ");

  const rawTerms = normalizedQuery
    .split(/[^a-z0-9]+/i)
    .filter((word) => word.length >= 3 || SHORT_SIGNAL_TERMS.has(word))
    .filter((word) => !STOP_WORDS.has(word));

  const expandedTerms = rawTerms.flatMap((term) => [
    term,
    ...(CONCEPT_HINTS[term] ?? []),
  ]);

  return [...new Set(expandedTerms)];
}

function countMatches(haystack: string, term: string): number {
  const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = haystack.match(new RegExp(`\\b${escapedTerm}\\b`, "gi"));
  return matches?.length ?? 0;
}

function isSourceFile(filePath: string): boolean {
  return SOURCE_EXTENSIONS.some((ext) => filePath.endsWith(ext));
}

function hasPathPart(filePath: string, parts: string[]): boolean {
  const normalizedPath = normalize(filePath);
  return parts.some((part) => normalizedPath.includes(part));
}

function scoreFile(file: CodeFile, terms: string[]): ScoredFile {
  const path = normalize(file.path);
  const fileName = normalize(file.path.split("/").pop() ?? file.path);
  const content = normalize(file.content);

  let score = 0;
  let matchedTermCount = 0;
  const matchedTerms: string[] = [];

  for (const term of terms) {
    const pathMatches = countMatches(path, term);
    const fileNameMatches = countMatches(fileName, term);
    const contentMatches = countMatches(content, term);

    if (pathMatches || fileNameMatches || contentMatches) {
      matchedTerms.push(term);
      matchedTermCount += pathMatches + fileNameMatches + contentMatches;
    }

    score += fileNameMatches * 30;
    score += pathMatches * 15;
    score += Math.min(contentMatches, 25) * 2;
  }

  if (matchedTerms.length > 0) {
    score += file.kind === "source" || isSourceFile(file.path) ? 20 : 5;
  }
  if (hasPathPart(file.path, TEST_PATH_PARTS)) score -= 15;
  if (hasPathPart(file.path, LOW_SIGNAL_PATH_PARTS)) score -= 30;

  // Requests-specific example: questions about sending requests should find sessions/adapters/api.
  // This is still generic enough because these names are common in HTTP client repos.
  if (
    terms.some((term) => ["request", "send", "http", "session", "adapter"].includes(term))
  ) {
    if (path.includes("session")) score += 35;
    if (path.includes("adapter")) score += 25;
    if (path.endsWith("api.py") || path.endsWith("api.ts") || path.endsWith("api.js")) {
      score += 20;
    }
  }

  return { file, score, matchedTerms, matchedTermCount };
}

function scoreLine(line: string, terms: string[]): number {
  const normalizedLine = normalize(line);

  return terms.reduce((score, term) => {
    const matches = countMatches(normalizedLine, term);
    return score + matches;
  }, 0);
}

function getSnippetAroundBestMatch(file: CodeFile, terms: string[]): CodeSnippet {
  const lines = file.content.split("\n");

  let bestLineIndex = 0;
  let bestLineScore = -1;

  lines.forEach((line, index) => {
    let lineScore = scoreLine(line, terms);

    if (/^\s*(export\s+)?(async\s+)?function\s+/.test(line)) lineScore += 3;
    if (/^\s*class\s+/.test(line)) lineScore += 3;
    if (/^\s*def\s+/.test(line)) lineScore += 3;
    if (/^\s*async\s+def\s+/.test(line)) lineScore += 3;
    if (/\.(send|request|get|post|put|delete|patch)\(/.test(line)) lineScore += 2;

    if (lineScore > bestLineScore) {
      bestLineScore = lineScore;
      bestLineIndex = index;
    }
  });

  const start = Math.max(0, bestLineIndex - 12);
  const end = Math.min(lines.length - 1, bestLineIndex + 20);

  return {
    filePath: file.path,
    startLine: start + 1,
    endLine: end + 1,
    content: lines
      .slice(start, end + 1)
      .map((line, index) => `${start + index + 1}: ${line}`)
      .join("\n"),
  };
}

export async function searchCode(
  repoId: string,
  question: string,
  limit = 6,
): Promise<CodeSnippet[]> {
  const indexedRepo = await getIndexedRepo(repoId);

  if (!indexedRepo) {
    throw new AppError(
      "Repository not found. Please ingest it again.",
      404,
      "INDEXED_REPO_NOT_FOUND",
    );
  }

  const terms = tokenize(question);

  if (terms.length === 0) {
    return [];
  }

  return indexedRepo.files
    .map((file) => scoreFile(file, terms))
    .filter((item) => item.matchedTerms.length > 0 && item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.matchedTermCount - a.matchedTermCount;
    })
    .slice(0, limit)
    .map((item) => {
      const snippet = getSnippetAroundBestMatch(item.file, item.matchedTerms);
      return {
        ...snippet,
        score: item.score,
        matchedTerms: item.matchedTerms,
      };
    });
}