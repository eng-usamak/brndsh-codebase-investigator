import type { CodeFile, CodeSnippet, RepoInfo } from "@/lib/types/investigation";

type IndexedRepo = {
  repo: RepoInfo;
  files: CodeFile[];
};

type ScoredFile = {
  file: CodeFile;
  score: number;
  matchedTerms: string[];
};

const repoStore = new Map<string, IndexedRepo>();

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

export function saveIndexedRepo(repo: RepoInfo, files: CodeFile[]) {
  repoStore.set(repo.id, { repo, files });
}

export function getIndexedRepo(repoId: string): IndexedRepo | undefined {
  return repoStore.get(repoId);
}

function normalize(value: string): string {
  return value.toLowerCase();
}

function tokenize(query: string): string[] {
  const rawTerms = normalize(query)
    .split(/[^a-z0-9_]+/i)
    .filter((word) => word.length >= 3)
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
  const matchedTerms: string[] = [];

  for (const term of terms) {
    const pathMatches = countMatches(path, term);
    const fileNameMatches = countMatches(fileName, term);
    const contentMatches = countMatches(content, term);

    if (pathMatches || fileNameMatches || contentMatches) {
      matchedTerms.push(term);
    }

    score += fileNameMatches * 30;
    score += pathMatches * 15;
    score += Math.min(contentMatches, 25) * 2;
  }

  if (isSourceFile(file.path)) score += 20;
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

  return { file, score, matchedTerms };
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

  const start = Math.max(0, bestLineIndex - 10);
  const end = Math.min(lines.length - 1, bestLineIndex + 16);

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

export function searchCode(
  repoId: string,
  question: string,
  limit = 8,
): CodeSnippet[] {
  const indexedRepo = getIndexedRepo(repoId);

  if (!indexedRepo) {
    throw new Error("Repository not found. Please ingest it again.");
  }

  const terms = tokenize(question);

  if (terms.length === 0) {
    return indexedRepo.files
      .filter((file) => isSourceFile(file.path))
      .slice(0, limit)
      .map((file) => getSnippetAroundBestMatch(file, []));
  }

  return indexedRepo.files
    .map((file) => scoreFile(file, terms))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => getSnippetAroundBestMatch(item.file, item.matchedTerms));
}