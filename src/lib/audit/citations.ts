import type { Citation, CitationCheckResult, CodeSnippet } from "@/lib/types/investigation";

const CITATION_REGEX = /`([^`:\n]+):(\d+)-(\d+)`/g;

export function extractCitationsFromAnswer(answer: string): Citation[] {
  const citations: Citation[] = [];
  const matches = answer.matchAll(CITATION_REGEX);

  for (const match of matches) {
    citations.push({
      filePath: match[1],
      startLine: Number(match[2]),
      endLine: Number(match[3]),
    });
  }

  return citations;
}

export function validateCitations(
  citations: Citation[],
  snippets: CodeSnippet[],
): CitationCheckResult[] {
  return citations.map((citation) => {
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
        reason: "Citation does not match any retrieved snippet or line range.",
      };
    }

    return {
      citation,
      isValid: true,
    };
  });
}