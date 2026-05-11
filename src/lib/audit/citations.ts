import type {
  Citation,
  CitationCheckResult,
  CodeFile,
  CodeSnippet,
  InvestigationAnswer,
} from "@/lib/types/investigation";

export function extractCitationsFromAnswer(
  answer: Pick<InvestigationAnswer, "evidence">,
): Citation[] {
  const citations = answer.evidence.flatMap((item) => item.citations);
  const uniqueCitations = new Map<string, Citation>();

  for (const citation of citations) {
    const key = `${citation.filePath}:${citation.startLine}-${citation.endLine}`;
    uniqueCitations.set(key, citation);
  }

  return [...uniqueCitations.values()];
}

export function validateCitations(
  citations: Citation[],
  snippets: CodeSnippet[],
  files: CodeFile[],
): CitationCheckResult[] {
  return citations.map((citation) => {
    const matchingFile = files.find((file) => file.path === citation.filePath);

    if (!matchingFile) {
      return {
        citation,
        isValid: false,
        reason: "Citation refers to a file that is not present in the indexed repository.",
      };
    }

    if (
      citation.startLine < 1 ||
      citation.endLine > matchingFile.totalLines ||
      citation.startLine > citation.endLine
    ) {
      return {
        citation,
        isValid: false,
        reason: "Citation line range is outside the indexed file bounds.",
      };
    }

    const matchingSnippet = snippets.find(
      (snippet) =>
        snippet.filePath === citation.filePath &&
        citation.startLine >= snippet.startLine &&
        citation.endLine <= snippet.endLine &&
        citation.startLine <= citation.endLine,
    );

    if (!matchingSnippet) {
      return {
        citation,
        isValid: false,
        reason: "Citation does not fall within any retrieved evidence snippet.",
      };
    }

    return {
      citation,
      isValid: true,
    };
  });
}