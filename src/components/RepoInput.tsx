type RepoInputProps = {
  repoUrl: string;
  isLoading: boolean;
  onRepoUrlChange: (value: string) => void;
  onIngest: () => void;
};

export function RepoInput({
  repoUrl,
  isLoading,
  onRepoUrlChange,
  onIngest,
}: RepoInputProps) {
  return (
    <section className="rounded-[26px] border border-emerald-400/12 bg-zinc-950/75 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.35)] backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.28em] text-emerald-200/70">
            Step 1
          </p>
          <h2 className="mt-3 text-xl font-semibold text-white">Index repository</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-400">
            Paste a public GitHub repository URL.
          </p>
        </div>
        <div className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-[11px] font-medium text-emerald-100">
          Public repos
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <label
          htmlFor="repo-url"
          className="text-[11px] font-medium uppercase tracking-[0.28em] text-zinc-500"
        >
          GitHub URL
        </label>
        <input
          id="repo-url"
          value={repoUrl}
          onChange={(event) => onRepoUrlChange(event.target.value)}
          placeholder="https://github.com/psf/requests"
          className="min-h-12 w-full rounded-2xl border border-zinc-800 bg-black/40 px-4 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-emerald-500/40 focus:ring-2 focus:ring-emerald-500/15"
        />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-xs leading-5 text-zinc-500">
          The repo is indexed before questions are enabled.
        </p>
        <button
          onClick={onIngest}
          disabled={isLoading || !repoUrl.trim()}
          className="shrink-0 rounded-2xl border border-emerald-300/40 bg-emerald-300 px-5 py-3 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-emerald-300"
        >
          {isLoading ? "Indexing..." : "Index repo"}
        </button>
      </div>
    </section>
  );
}