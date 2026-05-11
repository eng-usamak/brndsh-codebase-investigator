"use client";

import { useState } from "react";
import { RepoInput } from "@/components/RepoInput";
import { QuestionBox } from "@/components/QuestionBox";
import { ResultPanels } from "@/components/ResultPanels";

type IngestResponse = {
  repo: {
    id: string;
    url: string;
    owner: string;
    name: string;
  };
  index: {
    fileCount: number;
    totalLines: number;
  };
};

type AskResponse = {
  answer: string;
  audit: string;
  citationChecks: {
    citation: {
      filePath: string;
      startLine: number;
      endLine: number;
    };
    isValid: boolean;
    reason?: string;
  }[];
  snippets: {
    filePath: string;
    startLine: number;
    endLine: number;
    content: string;
  }[];
};

export default function Home() {
  const [repoUrl, setRepoUrl] = useState("https://github.com/psf/requests");
  const [question, setQuestion] = useState(
    "How are HTTP requests sent in this library?",
  );

  const [repoId, setRepoId] = useState<string>();
  const [repoSummary, setRepoSummary] = useState<string>();
  const [result, setResult] = useState<AskResponse>();

  const [isIngesting, setIsIngesting] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string>();

  async function ingestRepo() {
    setError(undefined);
    setResult(undefined);
    setIsIngesting(true);

    try {
      const response = await fetch("/api/ingest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ repoUrl }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to ingest repository.");
      }

      const ingestData = data as IngestResponse;

      setRepoId(ingestData.repo.id);
      setRepoSummary(
        `${ingestData.repo.owner}/${ingestData.repo.name} indexed — ${ingestData.index.fileCount} files, ${ingestData.index.totalLines} lines`,
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setIsIngesting(false);
    }
  }

  async function askQuestion() {
    if (!repoId) return;

    setError(undefined);
    setIsAsking(true);

    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          repoId,
          question,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to answer question.");
      }

      setResult(data as AskResponse);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setIsAsking(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-5 py-8 text-zinc-900">
      <div className="mx-auto grid max-w-6xl gap-6">
        <header className="rounded-3xl bg-zinc-900 p-8 text-white shadow-sm">
          <p className="text-sm font-medium text-zinc-300">
            Codebase Investigator
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-tight sm:text-5xl">
            Ask questions about a GitHub repo and get grounded answers with an
            audit trail.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-zinc-300">
            The system retrieves relevant code snippets, answers with citations,
            validates cited line ranges, and runs a separate audit pass.
          </p>
        </header>

        <div className="grid gap-5 lg:grid-cols-[420px_1fr]">
          <div className="grid content-start gap-5">
            <RepoInput
              repoUrl={repoUrl}
              isLoading={isIngesting}
              onRepoUrlChange={setRepoUrl}
              onIngest={ingestRepo}
            />

            {repoSummary && (
              <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
                {repoSummary}
              </div>
            )}

            <QuestionBox
              question={question}
              repoId={repoId}
              isLoading={isAsking}
              onQuestionChange={setQuestion}
              onAsk={askQuestion}
            />

            {error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}
          </div>

          <ResultPanels
            answer={result?.answer}
            audit={result?.audit}
            citationChecks={result?.citationChecks}
            snippets={result?.snippets}
          />
        </div>
      </div>
    </main>
  );
}