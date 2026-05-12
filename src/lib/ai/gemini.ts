import { GoogleGenerativeAI } from "@google/generative-ai";
import { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { structuredAnswerSchema } from "@/lib/ai/schemas";
import type { Citation, CodeSnippet, InvestigationAnswer } from "@/lib/types/investigation";

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
const DEFAULT_GEMINI_MODELS = [
  env.GEMINI_MODEL,
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-3-flash",
  "gemini-3.1-pro",
].filter((value, index, array): value is string => Boolean(value) && array.indexOf(value) === index);
const MAX_RETRIES_PER_MODEL = 3;

type GenerateAnswerInput = {
  question: string;
  snippets: CodeSnippet[];
};

export async function generateGroundedAnswer({
  question,
  snippets,
}: GenerateAnswerInput): Promise<InvestigationAnswer> {
  const evidence = snippets
    .map(
      (snippet, index) => `
[Snippet ${index + 1}]
File: ${snippet.filePath}
Lines: ${snippet.startLine}-${snippet.endLine}
Code:
${snippet.content}
`,
    )
    .join("\n\n");

  const prompt = `
You are a senior software engineer investigating a codebase.

Answer the user's question using ONLY the provided code snippets.
Do not invent files, functions, behavior, or citations.
If the provided snippets are not enough, say what is missing.

Rules:
- You MUST include at least 1 bullet in the Evidence section.
- Keep the Summary to 2 short sentences maximum.
- If a point is not supported by a cited snippet, do not put it in Summary.
- Keep the answer practical and specific.
- Every evidence claim must include at least one citation.
- Use only file paths and line ranges that exist in the provided snippets.
- Put uncertain or missing information in assumptions.
- Suggested improvements must mention only changes that can be justified from the snippets.
- Return ONLY the exact sections below.
- Every evidence bullet must use the format:
  - <claim> :: \`file/path.ts:10-20\`, \`file/path.ts:30-40\`
- If a section has no items, write \`- None\`.

User question:
${question}

Available code evidence:
${evidence}

## Summary
<direct answer>

## Evidence
- <claim> :: \`file/path.ts:10-20\`
- <claim> :: \`file/path.ts:30-40\`

## Assumptions
- <uncertainty or missing evidence>

## Suggested Improvements
- <careful, evidence-based improvement suggestion>
`;

  try {
    const answerText = await generateAnswerText(prompt);
    const parsed = parseAnswerText(answerText);
    const validated = structuredAnswerSchema.parse(parsed);
    const withFallbackEvidence =
      validated.evidence.length > 0
        ? validated
        : {
            ...validated,
            evidence: buildFallbackEvidence(snippets),
            assumptions: [
              ...validated.assumptions,
              "Structured evidence bullets were reconstructed from the top retrieved snippets because the answer model omitted them.",
            ],
          };
    const citations = withFallbackEvidence.evidence.flatMap(
      (item) => item.citations,
    );

    return {
      ...withFallbackEvidence,
      citations,
    };
  } catch (error) {
    throw new AppError(
      error instanceof Error
        ? `Failed to generate a structured answer: ${error.message}`
        : "Failed to generate a structured answer.",
      502,
      "ANSWER_GENERATION_FAILED",
    );
  }
}

async function generateAnswerText(prompt: string) {
  let lastError: unknown;

  for (const modelName of DEFAULT_GEMINI_MODELS) {
    for (let attempt = 1; attempt <= MAX_RETRIES_PER_MODEL; attempt += 1) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 900,
          },
        });

        const result = await model.generateContent(prompt);
        return result.response.text();
      } catch (error) {
        lastError = error;

        if (!isRetriableGeminiError(error)) {
          break;
        }

        if (attempt < MAX_RETRIES_PER_MODEL) {
          await sleep(attempt * 1000);
        }
      }
    }
  }

  throw lastError ?? new Error("Gemini did not return a response.");
}

function parseAnswerText(text: string) {
  return {
    summary: readSectionBody(text, "Summary") || "No summary returned.",
    evidence: parseEvidenceItems(readSectionBody(text, "Evidence")),
    assumptions: parseListSection(readSectionBody(text, "Assumptions")),
    suggestedImprovements: parseListSection(
      readSectionBody(text, "Suggested Improvements"),
    ),
  };
}

function readSectionBody(text: string, title: string) {
  const regex = new RegExp(
    `##\\s+${escapeRegExp(title)}\\s*\\n([\\s\\S]*?)(?=\\n##\\s+|$)`,
    "i",
  );
  return text.match(regex)?.[1]?.trim() ?? "";
}

function parseEvidenceItems(section: string) {
  return parseListSection(section)
    .map((item) => {
      const citations = extractCitations(item);
      const claim = item
        .replace(/\s*::\s*`[^`]+`(?:,\s*`[^`]+`)*/g, "")
        .trim();

      if (!claim || citations.length === 0) {
        return undefined;
      }

      return {
        claim,
        citations,
      };
    })
    .filter((item): item is { claim: string; citations: Citation[] } => Boolean(item));
}

function parseListSection(section: string) {
  return section
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim())
    .filter((line) => line && line.toLowerCase() !== "none");
}

function extractCitations(text: string): Citation[] {
  const citations = [...text.matchAll(/`([^`:\n]+):(\d+)-(\d+)`/g)];

  return citations.map((match) => ({
    filePath: match[1],
    startLine: Number(match[2]),
    endLine: Number(match[3]),
  }));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildFallbackEvidence(snippets: CodeSnippet[]) {
  return snippets.slice(0, 3).map((snippet) => {
    const matchedTerms = snippet.matchedTerms?.slice(0, 2).join(", ");
    const claim = matchedTerms
      ? `Relevant ${matchedTerms} logic appears in ${snippet.filePath}.`
      : `Relevant implementation context appears in ${snippet.filePath}.`;

    return {
      claim,
      citations: [
        {
          filePath: snippet.filePath,
          startLine: snippet.startLine,
          endLine: snippet.endLine,
        },
      ],
    };
  });
}

function isRetriableGeminiError(error: unknown) {
  if (!(error instanceof Error)) return false;

  const message = error.message.toLowerCase();
  return (
    message.includes("503") ||
    message.includes("429") ||
    message.includes("500") ||
    message.includes("service unavailable") ||
    message.includes("high demand") ||
    message.includes("resource exhausted")
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}