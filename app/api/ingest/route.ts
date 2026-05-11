import { NextResponse } from "next/server";
import { z } from "zod";
import { toErrorPayload } from "@/lib/errors";
import { cloneRepository } from "@/lib/repo/clone";
import { readCodeFiles } from "@/lib/repo/files";
import {
  findIndexedRepoByUrl,
  getIndexSummary,
  saveIndexedRepo,
} from "@/lib/search/indexer";

const ingestSchema = z.object({
  repoUrl: z.string().url(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { repoUrl } = ingestSchema.parse(body);

    const existingRepo = await findIndexedRepoByUrl(repoUrl);
    if (existingRepo) {
      return NextResponse.json({
        repo: existingRepo.repo,
        index: existingRepo.index,
      });
    }

    const repo = await cloneRepository(repoUrl);
    const files = await readCodeFiles(repo.localPath);
    await saveIndexedRepo(repo, files);

    return NextResponse.json({
      repo,
      index: getIndexSummary(files),
    });
  } catch (error) {
    const payload = toErrorPayload(error, "Failed to ingest repository.");

    return NextResponse.json(
      {
        error: payload.error,
      },
      { status: payload.status },
    );
  }
}