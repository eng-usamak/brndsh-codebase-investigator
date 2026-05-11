import { NextResponse } from "next/server";
import { z } from "zod";
import { searchCode } from "@/lib/search/indexer";
import { generateGroundedAnswer } from "@/lib/ai/gemini";
import { generateAudit } from "@/lib/ai/groq";
import {
  extractCitationsFromAnswer,
  validateCitations,
} from "@/lib/audit/citations";

const askSchema = z.object({
  repoId: z.string().min(1),
  question: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { repoId, question } = askSchema.parse(body);

    const snippets = searchCode(repoId, question, 3);

    if (snippets.length === 0) {
      return NextResponse.json({
        answer:
          "I could not find relevant code snippets for this question. Try asking with a more specific file, function, feature, or keyword.",
        snippets: [],
        audit: {
          summary: "No audit generated because no relevant snippets were found.",
          citationChecks: [],
        },
      });
    }

    const answer = await generateGroundedAnswer({
      question,
      snippets,
    });

    const citations = extractCitationsFromAnswer(answer);
    const citationChecks = validateCitations(citations, snippets);

    const audit = await generateAudit({
      question,
      answer,
      snippets,
      citationChecks,
    });

    return NextResponse.json({
      answer,
      audit,
      citationChecks,
      snippets,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to answer question.";

    return NextResponse.json(
      {
        error: message,
      },
      { status: 400 },
    );
  }
}