"use client";

import { useState } from "react";
import { RepoInput } from "@/components/RepoInput";
import { QuestionBox } from "@/components/QuestionBox";
import { ResultPanels } from "@/components/ResultPanels";
import type { AskResponse, IngestResponse } from "@/lib/types/investigation";

type RepoSummary = {
  owner: string;
  name: string;
  fileCount: number;
  totalLines: number;
  reusedExistingIndex: boolean;
};

const exampleQuestions = [
  "How does auth work here, and what would you change about it?",
  "This signup flow feels off. Walk me through it and flag anything risky.",
  "Is there dead code here? What is safe to delete first?",
];

export default function Home() {
  const [repoUrl, setRepoUrl] = useState("https://github.com/psf/requests");
  const [question, setQuestion] = useState(
    "How are HTTP requests sent in this library?",
  );

  const [repoId, setRepoId] = useState<string>();
  const [repoSummary, setRepoSummary] = useState<RepoSummary>();
  const [result, setResult] = useState<AskResponse>();

  const [isIngesting, setIsIngesting] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string>();

  const hasResults = Boolean(
    result?.answer || result?.audit || (result?.snippets.length ?? 0) > 0,
  );
  const status = error
    ? "Action needed"
    : isAsking
      ? "Investigating"
      : isIngesting
        ? "Indexing repository"
        : hasResults
          ? "Answer ready"
          : repoId
            ? "Ready for questions"
            : "Awaiting repository";

  const statusClassName = error
    ? "border-rose-400/20 bg-rose-400/8 text-rose-100"
    : hasResults || repoId
      ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-100"
      : "border-zinc-800 bg-zinc-900/80 text-zinc-200";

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
        throw new Error(data.error?.message ?? "Failed to ingest repository.");
      }

      const ingestData = data as IngestResponse;

      setRepoId(ingestData.repo.id);
      setRepoSummary({
        owner: ingestData.repo.owner,
        name: ingestData.repo.name,
        fileCount: ingestData.index.fileCount,
        totalLines: ingestData.index.totalLines,
        reusedExistingIndex: ingestData.index.reusedExistingIndex,
      });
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
        throw new Error(data.error?.message ?? "Failed to answer question.");
      }

      setResult(data as AskResponse);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setIsAsking(false);
    }
  }

  return (
    <main className="relative min-h-screen px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <div className="relative mx-auto flex max-w-7xl flex-col gap-6">
        <header className="overflow-hidden rounded-[32px] border border-zinc-800 bg-zinc-950/80 p-6 shadow-[0_30px_120px_rgba(0,0,0,0.35)] backdrop-blur xl:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center rounded-full border border-zinc-800 bg-zinc-900/80 px-3 py-1 text-xs font-medium uppercase tracking-[0.3em] text-zinc-300">
                Codebase Investigator
              </div>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                Investigate public repos.
              </h1>
              <p className="mt-4 text-sm leading-7 text-zinc-400 sm:text-base">
                Paste a GitHub URL, ask a question, and review the answer with its
                audit and supporting snippets.
              </p>
            </div>

            <div
              className={`inline-flex items-center rounded-full border px-4 py-2 text-sm font-medium ${statusClassName}`}
            >
              {status}
            </div>
          </div>
        </header>

        <section className="grid gap-5 xl:grid-cols-[0.88fr_1.12fr]">
          <RepoInput
            repoUrl={repoUrl}
            isLoading={isIngesting}
            onRepoUrlChange={setRepoUrl}
            onIngest={ingestRepo}
          />

          <QuestionBox
            question={question}
            repoId={repoId}
            isLoading={isAsking}
            examples={exampleQuestions}
            onQuestionChange={setQuestion}
            onAsk={askQuestion}
          />
        </section>

        {(repoSummary || error) && (
          <section className={`grid gap-3 ${repoSummary && error ? "md:grid-cols-2" : ""}`}>
            {repoSummary && (
              <div className="rounded-[24px] border border-emerald-400/20 bg-[linear-gradient(135deg,rgba(6,78,59,0.32),rgba(9,9,11,0.96))] p-5 text-sm text-emerald-50 shadow-[0_18px_48px_rgba(16,185,129,0.08)]">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.24em] text-emerald-200">
                      <span className="h-2 w-2 rounded-full bg-emerald-300" />
                      Repository indexed
                    </div>
                    <p className="mt-3 text-lg font-semibold text-white">
                      {repoSummary.owner}/{repoSummary.name}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-emerald-100/75">
                      {repoSummary.reusedExistingIndex
                        ? "Reused the existing on-disk index for faster follow-up work."
                        : "Ready for investigation and follow-up questions."}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <StatPill
                      label="Files"
                      value={repoSummary.fileCount.toLocaleString()}
                    />
                    <StatPill
                      label="Lines"
                      value={repoSummary.totalLines.toLocaleString()}
                    />
                    {repoId && <StatPill label="Repo ID" value={repoId} mono />}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-[24px] border border-rose-400/20 bg-rose-400/10 p-4 text-sm text-rose-100 shadow-[0_18px_48px_rgba(244,63,94,0.12)]">
                <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-rose-200/80">
                  Request error
                </p>
                <p className="mt-2 leading-6">{error}</p>
              </div>
            )}
          </section>
        )}

        <section className="rounded-[32px] border border-zinc-800 bg-zinc-950/80 p-4 shadow-[0_30px_120px_rgba(0,0,0,0.35)] backdrop-blur sm:p-6">
          <div className="mb-6 border-b border-zinc-800 pb-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.28em] text-zinc-500">
                Workspace
              </p>
              <h2 className="mt-3 text-2xl font-semibold text-white sm:text-3xl">
                Investigation output
              </h2>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                The answer, audit, and retrieved snippets appear here.
              </p>
            </div>
          </div>

          <ResultPanels
            answer={result?.answer}
            audit={result?.audit}
            citationChecks={result?.citationChecks}
            snippets={result?.snippets}
          />
        </section>
      </div>
    </main>
  );
}

function StatPill({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-emerald-400/20 bg-black/20 px-3 py-2">
      <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-emerald-200/70">
        {label}
      </p>
      <p className={`mt-1 text-sm text-white ${mono ? "font-mono text-xs" : "font-semibold"}`}>
        {value}
      </p>
    </div>
  );
}