import { NextResponse } from "next/server";
import { z } from "zod";
import { cloneRepository } from "@/lib/repo/clone";
import { readCodeFiles } from "@/lib/repo/files";
import { saveIndexedRepo } from "@/lib/search/indexer";

const ingestSchema = z.object({
  repoUrl: z.string().url(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { repoUrl } = ingestSchema.parse(body);

    const repo = await cloneRepository(repoUrl);
    const files = await readCodeFiles(repo.localPath);
    
    saveIndexedRepo(repo, files);

    return NextResponse.json({
      repo,
      index: {
        fileCount: files.length,
        totalLines: files.reduce((sum, file) => sum + file.totalLines, 0),
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to ingest repository.";

    return NextResponse.json(
      {
        error: message,
      },
      { status: 400 },
    );
  }
}