import { z } from "zod";

export const citationSchema = z
  .object({
    filePath: z.string().min(1),
    startLine: z.number().int().positive(),
    endLine: z.number().int().positive(),
  })
  .refine((value) => value.endLine >= value.startLine, {
    message: "Citation endLine must be greater than or equal to startLine.",
    path: ["endLine"],
  });

export const answerEvidenceSchema = z.object({
  claim: z.string().min(1),
  citations: z.array(citationSchema).min(1),
});

export const structuredAnswerSchema = z.object({
  summary: z.string().min(1),
  evidence: z.array(answerEvidenceSchema).default([]),
  assumptions: z.array(z.string().min(1)).default([]),
  suggestedImprovements: z.array(z.string().min(1)).default([]),
});

export const auditExplanationSchema = z.object({
  summary: z.string().min(1),
  supportedClaims: z.array(z.string().min(1)).default([]),
  unsupportedClaims: z.array(z.string().min(1)).default([]),
  citationIssues: z.array(z.string().min(1)).default([]),
  riskySuggestions: z.array(z.string().min(1)).default([]),
  verdictReason: z.string().min(1),
});

export function parseStructuredModelResponse<T>(
  rawText: string,
  schema: z.ZodType<T>,
): T {
  const normalized = rawText.trim();
  const candidates = [
    normalized,
    normalized
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, ""),
    extractFencedJson(normalized),
    extractJsonObject(normalized),
  ].filter((candidate): candidate is string => Boolean(candidate));

  let lastError: unknown;

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      return schema.parse(parsed);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError ?? new Error("Model did not return valid structured JSON.");
}

function extractFencedJson(text: string) {
  const match = text.match(/```json\s*([\s\S]*?)```/i);
  return match?.[1]?.trim();
}

function extractJsonObject(text: string) {
  const start = text.indexOf("{");
  if (start === -1) return undefined;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (char === "\\") {
      escaped = true;
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;

    if (depth === 0) {
      return text.slice(start, index + 1);
    }
  }

  return undefined;
}
