import os from "os";
import path from "path";

const STORAGE_ROOT = path.join(os.tmpdir(), "codebase-investigator");

export const REPOS_ROOT = path.join(STORAGE_ROOT, "repos");
export const INDEX_ROOT = path.join(STORAGE_ROOT, "indexed-repos");
