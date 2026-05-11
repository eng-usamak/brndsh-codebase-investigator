import type {
  AuditResult,
  CitationCheckResult,
  CodeSnippet,
  DeterministicTrustSignals,
  InvestigationAnswer,
} from "@/lib/types/investigation";

type TrustEvaluation = {
  finalVerdict: AuditResult["finalVerdict"];
  verdictReason: string;
  deterministicSignals: DeterministicTrustSignals;
  citationIssues: string[];
};

export function evaluateDeterministicTrust(
  answer: InvestigationAnswer,
  snippets: CodeSnippet[],
  citationChecks: CitationCheckResult[],
): TrustEvaluation {
  const invalidCitationCount = citationChecks.filter((check) => !check.isValid).length;
  const uniqueFileCount = new Set(snippets.map((snippet) => snippet.filePath)).size;

  const deterministicSignals: DeterministicTrustSignals = {
    snippetCount: snippets.length,
    uniqueFileCount,
    evidenceClaimCount: answer.evidence.length,
    citationCount: answer.citations.length,
    invalidCitationCount,
    hasAssumptions: answer.assumptions.length > 0,
    insufficientEvidence:
      snippets.length === 0 ||
      answer.evidence.length === 0 ||
      answer.citations.length === 0,
  };

  const citationIssues = citationChecks
    .filter((check) => !check.isValid)
    .map(
      (check) =>
        `${check.citation.filePath}:${check.citation.startLine}-${check.citation.endLine} — ${check.reason}`,
    );

  if (deterministicSignals.snippetCount === 0) {
    return {
      finalVerdict: "not_trustworthy",
      verdictReason: "No relevant code evidence was retrieved for this answer.",
      deterministicSignals,
      citationIssues: ["No relevant snippets were retrieved for the question."],
    };
  }

  if (deterministicSignals.citationCount === 0) {
    return {
      finalVerdict: "not_trustworthy",
      verdictReason: "The answer does not include any citations for its claims.",
      deterministicSignals,
      citationIssues: ["The answer did not provide any citations."],
    };
  }

  if (invalidCitationCount > 0) {
    return {
      finalVerdict: "not_trustworthy",
      verdictReason:
        "One or more citations are invalid or not grounded in the retrieved evidence.",
      deterministicSignals,
      citationIssues,
    };
  }

  if (deterministicSignals.hasAssumptions) {
    return {
      finalVerdict: "partially_trustworthy",
      verdictReason:
        "The answer is grounded in evidence, but it still contains explicit assumptions or gaps.",
      deterministicSignals,
      citationIssues,
    };
  }

  return {
    finalVerdict: "trustworthy",
    verdictReason:
      "The answer provides grounded evidence with valid citations and no declared evidence gaps.",
    deterministicSignals,
    citationIssues,
  };
}
