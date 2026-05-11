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
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-zinc-900">Repository</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Paste a public GitHub repository URL to index it.
      </p>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          value={repoUrl}
          onChange={(event) => onRepoUrlChange(event.target.value)}
          placeholder="https://github.com/psf/requests"
          className="min-h-11 flex-1 rounded-xl border border-zinc-300 px-4 text-sm outline-none focus:border-zinc-900"
        />
        <button
          onClick={onIngest}
          disabled={isLoading || !repoUrl.trim()}
          className="rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? "Indexing..." : "Index repo"}
        </button>
      </div>
    </section>
  );
}