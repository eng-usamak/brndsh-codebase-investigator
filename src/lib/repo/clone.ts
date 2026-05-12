import path from "path";
import fs from "fs/promises";
import { nanoid } from "nanoid";
import * as tar from "tar";
import { AppError } from "@/lib/errors";
import { REPOS_ROOT } from "@/lib/storage";
import type { RepoInfo } from "../types/investigation";

const GITHUB_API_BASE = "https://api.github.com";
const REQUEST_TIMEOUT_MS = 30_000;

export function parseGitHubUrl(url: string): { owner: string; name: string } {
  const parsed = new URL(url);
  const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");

  if (hostname !== "github.com") {
    throw new AppError(
      "Only public GitHub repository URLs are supported.",
      400,
      "UNSUPPORTED_REPOSITORY_HOST",
    );
  }

  const parts = parsed.pathname.split("/").filter(Boolean);

  if (parts.length < 2) {
    throw new AppError("Invalid GitHub repository URL.", 400, "INVALID_REPO_URL");
  }

  return {
    owner: parts[0],
    name: parts[1].replace(/\.git$/, ""),
  };
}

export function normalizeGitHubUrl(url: string): string {
  const { owner, name } = parseGitHubUrl(url);
  return `https://github.com/${owner}/${name}`;
}

type GitHubRepoResponse = {
  default_branch: string;
};

type GitHubCommitResponse = {
  sha: string;
};

export async function cloneRepository(repoUrl: string): Promise<RepoInfo> {
  const { owner, name } = parseGitHubUrl(repoUrl);
  const normalizedUrl = normalizeGitHubUrl(repoUrl);

  await fs.mkdir(REPOS_ROOT, { recursive: true });

  const id = nanoid(10);
  const localPath = path.join(REPOS_ROOT, id);
  const archivePath = path.join(REPOS_ROOT, `${id}.tar.gz`);

  try {
    const repoData = await fetchGitHubJson<GitHubRepoResponse>(
      `${GITHUB_API_BASE}/repos/${owner}/${name}`,
    );
    const defaultBranch = repoData.default_branch;

    const commitData = await fetchGitHubJson<GitHubCommitResponse>(
      `${GITHUB_API_BASE}/repos/${owner}/${name}/commits/${encodeURIComponent(defaultBranch)}`,
    );

    await fs.mkdir(localPath, { recursive: true });
    await downloadGitHubArchive({
      owner,
      name,
      branch: defaultBranch,
      archivePath,
    });
    await tar.x({
      file: archivePath,
      cwd: localPath,
      strip: 1,
    });
    await fs.rm(archivePath, { force: true });

    return {
      id,
      url: repoUrl,
      normalizedUrl,
      owner,
      name,
      defaultBranch,
      localPath,
      indexedAt: new Date().toISOString(),
      commitSha: commitData.sha,
    };
  } catch (error) {
    await fs.rm(localPath, { recursive: true, force: true });
    await fs.rm(archivePath, { force: true });

    throw new AppError(
      error instanceof AppError
        ? error.message
        : error instanceof Error
          ? `Failed to download repository archive: ${error.message}`
          : "Failed to download repository archive.",
      error instanceof AppError ? error.status : 502,
      error instanceof AppError ? error.code : "REPOSITORY_CLONE_FAILED",
    );
  }
}

async function fetchGitHubJson<T>(url: string): Promise<T> {
  const response = await fetchWithTimeout(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "codebase-investigator",
    },
  });

  if (!response.ok) {
    throw new AppError(
      `GitHub API request failed with status ${response.status}.`,
      response.status === 404 ? 404 : 502,
      response.status === 404 ? "REPOSITORY_NOT_FOUND" : "GITHUB_API_FAILED",
    );
  }

  return (await response.json()) as T;
}

async function downloadGitHubArchive({
  owner,
  name,
  branch,
  archivePath,
}: {
  owner: string;
  name: string;
  branch: string;
  archivePath: string;
}) {
  const archiveUrl = `https://codeload.github.com/${owner}/${name}/tar.gz/refs/heads/${encodeURIComponent(branch)}`;
  const response = await fetchWithTimeout(archiveUrl, {
    headers: {
      "User-Agent": "codebase-investigator",
    },
  });

  if (!response.ok) {
    throw new AppError(
      `GitHub archive download failed with status ${response.status}.`,
      502,
      "REPOSITORY_DOWNLOAD_FAILED",
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  await fs.writeFile(archivePath, Buffer.from(arrayBuffer));
}

async function fetchWithTimeout(
  input: string,
  init?: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new AppError(
        "Request to GitHub timed out.",
        504,
        "GITHUB_REQUEST_TIMEOUT",
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}