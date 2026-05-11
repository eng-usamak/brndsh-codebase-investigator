import type {
  AuditResult,
  CitationCheckResult,
  CodeSnippet,
  InvestigationAnswer,
} from "@/lib/types/investigation";

type ResultPanelsProps = {
  answer?: InvestigationAnswer;
  audit?: AuditResult;
  citationChecks?: CitationCheckResult[];
  snippets?: CodeSnippet[];
};

export function ResultPanels({
  answer,
  audit,
  citationChecks = [],
  snippets = [],
}: ResultPanelsProps) {
  if (!answer && !audit && snippets.length === 0) {
    return (
      <section className="rounded-[26px] border border-dashed border-zinc-800 bg-black/30 p-10 text-center backdrop-blur">
        <h3 className="text-2xl font-semibold text-white">Results appear here</h3>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-zinc-400">
          Index a repository, ask a question, and review the answer with its audit
          and snippets.
        </p>
      </section>
    );
  }

  return (
    <div className="grid gap-5">
      {(answer || audit) && (
        <div className={`grid gap-5 ${answer && audit ? "xl:grid-cols-2" : ""}`}>
          {answer && (
            <Panel
              title="Answer"
              eyebrow="Grounded response"
              badge={`${answer.evidence.length} claim${answer.evidence.length === 1 ? "" : "s"}`}
              tone="emerald"
            >
              <div className="space-y-6">
                <SectionBlock title="Summary">
                  <p className="text-sm leading-7 text-zinc-300">{answer.summary}</p>
                </SectionBlock>

                <SectionBlock title="Evidence">
                  {answer.evidence.length > 0 ? (
                    <div className="space-y-3">
                      {answer.evidence.map((item, index) => (
                        <div
                          key={`${item.claim}-${index}`}
                          className="rounded-2xl border border-emerald-400/12 bg-black/20 p-4"
                        >
                          <p className="text-sm leading-7 text-zinc-200">{item.claim}</p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {item.citations.map((citation, citationIndex) => (
                              <span
                                key={`${citation.filePath}-${citation.startLine}-${citationIndex}`}
                                className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-mono text-emerald-100"
                              >
                                {citation.filePath}:{citation.startLine}-{citation.endLine}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyListMessage message="No evidence claims were returned." />
                  )}
                </SectionBlock>

                <SectionList
                  title="Assumptions / gaps"
                  items={answer.assumptions}
                  emptyMessage="No gaps declared."
                />
                <SectionList
                  title="Suggested improvements"
                  items={answer.suggestedImprovements}
                  emptyMessage="No improvements suggested."
                />
              </div>
            </Panel>
          )}

          {audit && (
            <Panel
              title="Audit"
              eyebrow="Independent review"
              badge={formatVerdict(audit.finalVerdict)}
              tone="amber"
            >
              <div className="space-y-6">
                <SectionBlock title="Summary">
                  <p className="text-sm leading-7 text-zinc-300">{audit.summary}</p>
                </SectionBlock>

                <SectionBlock title="Deterministic trust signals">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <SignalCard
                      label="Verdict"
                      value={formatVerdict(audit.finalVerdict)}
                    />
                    <SignalCard
                      label="Invalid citations"
                      value={String(audit.deterministicSignals.invalidCitationCount)}
                    />
                    <SignalCard
                      label="Evidence claims"
                      value={String(audit.deterministicSignals.evidenceClaimCount)}
                    />
                    <SignalCard
                      label="Unique files"
                      value={String(audit.deterministicSignals.uniqueFileCount)}
                    />
                  </div>
                  <p className="mt-4 text-sm leading-7 text-zinc-300">
                    {audit.verdictReason}
                  </p>
                </SectionBlock>

                <SectionList
                  title="Supported claims"
                  items={audit.supportedClaims}
                  emptyMessage="No supported claims identified."
                />
                <SectionList
                  title="Unsupported or weak claims"
                  items={audit.unsupportedClaims}
                  emptyMessage="No unsupported claims identified."
                />
                <SectionList
                  title="Citation issues"
                  items={audit.citationIssues}
                  emptyMessage="No citation issues found."
                />
                <SectionList
                  title="Risky suggestions"
                  items={audit.riskySuggestions}
                  emptyMessage="No risky suggestions identified."
                />
              </div>
            </Panel>
          )}
        </div>
      )}

      {citationChecks.length > 0 && (
        <Panel
          title="Citation checks"
          eyebrow="Verification"
          badge={`${citationChecks.length} check${citationChecks.length === 1 ? "" : "s"}`}
          tone="neutral"
        >
          <div className="space-y-2">
            {citationChecks.map((check, index) => (
              <div
                key={index}
                className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-4 text-sm"
              >
                <div className="font-mono text-xs text-zinc-400">
                  {check.citation.filePath}:{check.citation.startLine}-
                  {check.citation.endLine}
                </div>
                <div
                  className={
                    check.isValid
                      ? "mt-2 text-zinc-200"
                      : "mt-2 text-rose-300"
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
        <Panel
          title="Retrieved snippets"
          eyebrow="Evidence"
          badge={`${snippets.length} source${snippets.length === 1 ? "" : "s"}`}
          tone="emerald"
        >
          <div className="space-y-4">
            {snippets.map((snippet, index) => (
              <details
                key={`${snippet.filePath}-${index}`}
                className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/75"
              >
                <summary className="cursor-pointer px-4 py-3 font-mono text-xs text-zinc-300">
                  {snippet.filePath}:{snippet.startLine}-{snippet.endLine}
                </summary>
                <pre className="overflow-x-auto border-t border-zinc-800 bg-black/30 p-4 text-xs leading-6 text-zinc-300">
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
  eyebrow,
  title,
  badge,
  tone = "neutral",
  children,
}: {
  eyebrow?: string;
  title: string;
  badge?: string;
  tone?: "neutral" | "emerald" | "amber";
  children: React.ReactNode;
}) {
  const styles = panelToneStyles[tone];

  return (
    <section className={`rounded-[26px] border bg-zinc-950/75 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.3)] backdrop-blur ${styles.panel}`}>
      <div className={`mb-5 flex items-start justify-between gap-4 border-b pb-4 ${styles.divider}`}>
        <div>
          {eyebrow && (
            <p className={`text-[11px] font-medium uppercase tracking-[0.28em] ${styles.eyebrow}`}>
              {eyebrow}
            </p>
          )}
          <h2 className="mt-2 text-lg font-semibold text-white">{title}</h2>
        </div>
        {badge && (
          <div className={`rounded-full border bg-black/30 px-3 py-1 text-xs font-medium ${styles.badge}`}>
            {badge}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

function SectionBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-zinc-500">
        {title}
      </h3>
      {children}
    </div>
  );
}

function SectionList({
  title,
  items,
  emptyMessage,
}: {
  title: string;
  items: string[];
  emptyMessage: string;
}) {
  return (
    <SectionBlock title={title}>
      {items.length > 0 ? (
        <ul className="space-y-2 text-sm leading-7 text-zinc-300">
          {items.map((item, index) => (
            <li key={`${title}-${index}`} className="flex gap-3">
              <span className="mt-[0.72rem] h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-500" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyListMessage message={emptyMessage} />
      )}
    </SectionBlock>
  );
}

function EmptyListMessage({ message }: { message: string }) {
  return <p className="text-sm leading-7 text-zinc-500">{message}</p>;
}

function SignalCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-black/20 p-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-zinc-500">
        {label}
      </p>
      <p className="mt-2 text-sm font-semibold text-white">{value}</p>
    </div>
  );
}

const panelToneStyles = {
  neutral: {
    panel: "border-zinc-800",
    divider: "border-zinc-800",
    eyebrow: "text-zinc-500",
    badge: "border-zinc-800 text-zinc-300",
  },
  emerald: {
    panel: "border-emerald-400/12",
    divider: "border-emerald-400/12",
    eyebrow: "text-emerald-200/70",
    badge: "border-emerald-400/20 text-emerald-100",
  },
  amber: {
    panel: "border-amber-400/12",
    divider: "border-amber-400/12",
    eyebrow: "text-amber-200/70",
    badge: "border-amber-400/20 text-amber-100",
  },
} as const;

function formatVerdict(verdict: string) {
  return verdict
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}