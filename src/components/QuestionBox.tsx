type QuestionBoxProps = {
  question: string;
  repoId?: string;
  isLoading: boolean;
  onQuestionChange: (value: string) => void;
  onAsk: () => void;
};

export function QuestionBox({
  question,
  repoId,
  isLoading,
  onQuestionChange,
  onAsk,
}: QuestionBoxProps) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-zinc-900">Ask a question</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Ask about architecture, risky code, dead code, async usage, auth, errors,
        or specific files.
      </p>

      <textarea
        value={question}
        onChange={(event) => onQuestionChange(event.target.value)}
        placeholder="How are HTTP requests sent in this library?"
        rows={4}
        className="mt-4 w-full resize-none rounded-xl border border-zinc-300 p-4 text-sm outline-none focus:border-zinc-900"
      />

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-zinc-500">
          {repoId ? `Repo indexed: ${repoId}` : "Index a repo first."}
        </p>

        <button
          onClick={onAsk}
          disabled={isLoading || !repoId || !question.trim()}
          className="rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? "Investigating..." : "Ask"}
        </button>
      </div>
    </section>
  );
}