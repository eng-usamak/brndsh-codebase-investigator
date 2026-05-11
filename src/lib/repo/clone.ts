import path from "path";
import fs from "fs/promises";
import simpleGit from "simple-git";
import { nanoid } from "nanoid";
import { AppError } from "@/lib/errors";
import type { RepoInfo } from "../types/investigation";

const REPOS_ROOT = path.join(process.cwd(), "tmp", "repos");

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

export async function cloneRepository(repoUrl: string): Promise<RepoInfo> {
  const { owner, name } = parseGitHubUrl(repoUrl);
  const normalizedUrl = normalizeGitHubUrl(repoUrl);

  await fs.mkdir(REPOS_ROOT, { recursive: true });

  const id = nanoid(10);
  const localPath = path.join(REPOS_ROOT, id);

  const git = simpleGit().env("GIT_TERMINAL_PROMPT", "0");

  try {
    await git.clone(normalizedUrl, localPath, ["--depth", "1", "--single-branch"]);

    const repoGit = simpleGit(localPath);
    const commitSha = await repoGit.revparse(["HEAD"]);

    return {
      id,
      url: repoUrl,
      normalizedUrl,
      owner,
      name,
      localPath,
      indexedAt: new Date().toISOString(),
      commitSha,
    };
  } catch (error) {
    await fs.rm(localPath, { recursive: true, force: true });

    throw new AppError(
      error instanceof Error
        ? `Failed to clone repository: ${error.message}`
        : "Failed to clone repository.",
      502,
      "REPOSITORY_CLONE_FAILED",
    );
  }
}