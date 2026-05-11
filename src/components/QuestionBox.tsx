type QuestionBoxProps = {
  question: string;
  repoId?: string;
  isLoading: boolean;
  examples: string[];
  onQuestionChange: (value: string) => void;
  onAsk: () => void;
};

export function QuestionBox({
  question,
  repoId,
  isLoading,
  examples,
  onQuestionChange,
  onAsk,
}: QuestionBoxProps) {
  return (
    <section className="rounded-[26px] border border-amber-400/12 bg-zinc-950/75 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.35)] backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.28em] text-amber-200/70">
            Step 2
          </p>
          <h2 className="mt-3 text-xl font-semibold text-white">
            Ask the investigator
          </h2>
          <p className="mt-1 text-sm leading-6 text-zinc-400">
            Ask about code, flows, or specific files.
          </p>
        </div>
        <div className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-[11px] font-medium text-amber-100">
          Multi-turn ready
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <label
          htmlFor="investigator-question"
          className="text-[11px] font-medium uppercase tracking-[0.28em] text-zinc-500"
        >
          Investigation prompt
        </label>
        <textarea
          id="investigator-question"
          value={question}
          onChange={(event) => onQuestionChange(event.target.value)}
          placeholder="How are HTTP requests sent in this library?"
          rows={4}
          className="w-full resize-none rounded-2xl border border-zinc-800 bg-black/40 p-4 text-sm leading-6 text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-amber-500/40 focus:ring-2 focus:ring-amber-500/15"
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => onQuestionChange(example)}
            className="rounded-full border border-zinc-800 bg-black/30 px-3 py-2 text-xs text-zinc-300 transition hover:border-amber-500/25 hover:bg-amber-500/10 hover:text-amber-50"
          >
            {example}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="max-w-[16rem] break-all text-xs leading-5 text-zinc-500">
          {repoId ? `Indexed repo id: ${repoId}` : "Index a repository to enable questions."}
        </p>

        <button
          onClick={onAsk}
          disabled={isLoading || !repoId || !question.trim()}
          className="shrink-0 rounded-2xl border border-amber-300/35 bg-amber-300 px-5 py-3 text-sm font-semibold text-amber-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:bg-amber-200/70 disabled:text-amber-900 disabled:opacity-60 disabled:hover:bg-amber-200/70"
        >
          {isLoading ? "Investigating..." : "Ask question"}
        </button>
      </div>
    </section>
  );
}