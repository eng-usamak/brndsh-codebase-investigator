import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError, toErrorPayload } from "@/lib/errors";
import { searchCode, getIndexedRepo } from "@/lib/search/indexer";
import { generateGroundedAnswer } from "@/lib/ai/gemini";
import { generateAudit } from "@/lib/ai/groq";
import {
  extractCitationsFromAnswer,
  validateCitations,
} from "@/lib/audit/citations";
import { evaluateDeterministicTrust } from "@/lib/audit/trust";
import type { AskResponse, InvestigationAnswer } from "@/lib/types/investigation";

const askSchema = z.object({
  repoId: z.string().min(1),
  question: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { repoId, question } = askSchema.parse(body);

    const indexedRepo = await getIndexedRepo(repoId);
    if (!indexedRepo) {
      throw new AppError(
        "Repository not found. Please ingest it again.",
        404,
        "INDEXED_REPO_NOT_FOUND",
      );
    }

    const snippets = await searchCode(repoId, question, 6);

    if (snippets.length === 0) {
      const answer: InvestigationAnswer = {
        summary:
          "I could not find relevant code snippets for this question. Try asking with a more specific file, function, feature, or keyword.",
        evidence: [],
        assumptions: [
          "No retrieved snippets were relevant enough to support a grounded answer.",
        ],
        suggestedImprovements: [],
        citations: [],
      };
      const trust = evaluateDeterministicTrust(answer, [], []);

      const response: AskResponse = {
        snippets: [],
        citationChecks: [],
        answer,
        audit: {
          summary:
            "No audit explanation was generated because the retrieval step did not find relevant evidence.",
          supportedClaims: [],
          unsupportedClaims: [
            "The system could not support any answer because no relevant snippets were retrieved.",
          ],
          citationIssues: trust.citationIssues,
          riskySuggestions: [],
          verdictReason: trust.verdictReason,
          deterministicSignals: trust.deterministicSignals,
          finalVerdict: trust.finalVerdict,
        },
      };

      return NextResponse.json(response);
    }

    const answer = await generateGroundedAnswer({
      question,
      snippets,
    });

    const citations = extractCitationsFromAnswer(answer);
    answer.citations = citations;

    const citationChecks = validateCitations(citations, snippets, indexedRepo.files);
    const trust = evaluateDeterministicTrust(answer, snippets, citationChecks);

    const auditExplanation = await generateAudit({
      question,
      answer,
      snippets,
      citationChecks,
      deterministicVerdict: trust.finalVerdict,
      deterministicSignals: trust.deterministicSignals,
      deterministicVerdictReason: trust.verdictReason,
      deterministicCitationIssues: trust.citationIssues,
    });

    const response: AskResponse = {
      answer,
      audit: {
        ...auditExplanation,
        citationIssues: [
          ...new Set([...trust.citationIssues, ...auditExplanation.citationIssues]),
        ],
        deterministicSignals: trust.deterministicSignals,
        finalVerdict: trust.finalVerdict,
        verdictReason: auditExplanation.verdictReason || trust.verdictReason,
      },
      citationChecks,
      snippets,
    };

    return NextResponse.json(response);
  } catch (error) {
    const payload = toErrorPayload(error, "Failed to answer question.");

    return NextResponse.json(
      {
        error: payload.error,
      },
      { status: payload.status },
    );
  }
}