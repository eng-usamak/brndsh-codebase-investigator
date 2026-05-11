type CitationCheck = {
  citation: {
    filePath: string;
    startLine: number;
    endLine: number;
  };
  isValid: boolean;
  reason?: string;
};

type Snippet = {
  filePath: string;
  startLine: number;
  endLine: number;
  content: string;
};

type ResultPanelsProps = {
  answer?: string;
  audit?: string;
  citationChecks?: CitationCheck[];
  snippets?: Snippet[];
};

export function ResultPanels({
  answer,
  audit,
  citationChecks = [],
  snippets = [],
}: ResultPanelsProps) {
  if (!answer && !audit && snippets.length === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
        Results will appear here after you ask a question.
      </section>
    );
  }

  return (
    <div className="grid gap-5">
      {answer && (
        <Panel title="Answer">
          <MarkdownText text={answer} />
        </Panel>
      )}

      {audit && (
        <Panel title="Audit">
          <MarkdownText text={audit} />
        </Panel>
      )}

      {citationChecks.length > 0 && (
        <Panel title="Citation checks">
          <div className="space-y-2">
            {citationChecks.map((check, index) => (
              <div
                key={index}
                className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm"
              >
                <div className="font-mono text-xs text-zinc-700">
                  {check.citation.filePath}:{check.citation.startLine}-
                  {check.citation.endLine}
                </div>
                <div
                  className={
                    check.isValid
                      ? "mt-1 text-green-700"
                      : "mt-1 text-red-700"
                  }
                >
                  {check.isValid ? "Valid citation" : check.reason}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {snippets.length > 0 && (
        <Panel title="Retrieved snippets">
          <div className="space-y-4">
            {snippets.map((snippet, index) => (
              <details
                key={`${snippet.filePath}-${index}`}
                className="rounded-xl border border-zinc-200 bg-zinc-50"
              >
                <summary className="cursor-pointer px-4 py-3 font-mono text-xs text-zinc-700">
                  {snippet.filePath}:{snippet.startLine}-{snippet.endLine}
                </summary>
                <pre className="overflow-x-auto border-t border-zinc-200 p-4 text-xs leading-5 text-zinc-800">
                  {snippet.content}
                </pre>
              </details>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}

function Panel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-lg font-semibold text-zinc-900">{title}</h2>
      {children}
    </section>
  );
}

function MarkdownText({ text }: { text: string }) {
  return (
    <div className="whitespace-pre-wrap text-sm leading-6 text-zinc-700">
      {text}
    </div>
  );
}