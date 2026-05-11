import path from "path";
import fs from "fs/promises";
import simpleGit from "simple-git";
import { nanoid } from "nanoid";
import type { RepoInfo } from "../types/investigation";

const REPOS_ROOT = path.join(process.cwd(), "tmp", "repos");

export function parseGitHubUrl(url: string): { owner: string; name: string } {
  const parsed = new URL(url);

  if (parsed.hostname !== "github.com") {
    throw new Error("Only public GitHub repository URLs are supported.");
  }

  const parts = parsed.pathname.split("/").filter(Boolean);

  if (parts.length < 2) {
    throw new Error("Invalid GitHub repository URL.");
  }

  return {
    owner: parts[0],
    name: parts[1].replace(/\.git$/, ""),
  };
}

export async function cloneRepository(repoUrl: string): Promise<RepoInfo> {
  const { owner, name } = parseGitHubUrl(repoUrl);

  await fs.mkdir(REPOS_ROOT, { recursive: true });

  const id = nanoid(10);
  const localPath = path.join(REPOS_ROOT, id);

  const git = simpleGit();

  await git.clone(repoUrl, localPath, ["--depth", "1"]);

  return {
    id,
    url: repoUrl,
    owner,
    name,
    localPath,
    indexedAt: new Date().toISOString(),
  };
}