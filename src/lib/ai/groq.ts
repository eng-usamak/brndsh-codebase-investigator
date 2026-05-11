import Groq from "groq-sdk";
import { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { auditExplanationSchema } from "@/lib/ai/schemas";
import type {
  AuditResult,
  CitationCheckResult,
  CodeSnippet,
  InvestigationAnswer,
} from "@/lib/types/investigation";

const groq = new Groq({
  apiKey: env.GROQ_API_KEY,
});

type GenerateAuditInput = {
  question: string;
  answer: InvestigationAnswer;
  snippets: CodeSnippet[];
  citationChecks: CitationCheckResult[];
  deterministicVerdict: AuditResult["finalVerdict"];
  deterministicSignals: AuditResult["deterministicSignals"];
  deterministicVerdictReason: string;
  deterministicCitationIssues: string[];
};

type AuditExplanation = Omit<AuditResult, "finalVerdict" | "deterministicSignals">;

export async function generateAudit({
  question,
  answer,
  snippets,
  citationChecks,
  deterministicVerdict,
  deterministicSignals,
  deterministicVerdictReason,
  deterministicCitationIssues,
}: GenerateAuditInput): Promise<AuditExplanation> {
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

  const citationSummary = citationChecks
    .map(
      (check) =>
        `- ${check.citation.filePath}:${check.citation.startLine}-${check.citation.endLine} => ${
          check.isValid ? "valid" : `invalid: ${check.reason}`
        }`,
    )
    .join("\n");

  const answerSummary = `
Summary: ${answer.summary}
Evidence claims:
${answer.evidence
  .map(
    (item) =>
      `- ${item.claim} :: ${item.citations
        .map(
          (citation) =>
            `\`${citation.filePath}:${citation.startLine}-${citation.endLine}\``,
        )
        .join(", ")}`,
  )
  .join("\n") || "- None"}
Assumptions:
${answer.assumptions.map((item) => `- ${item}`).join("\n") || "- None"}
Suggested improvements:
${answer.suggestedImprovements.map((item) => `- ${item}`).join("\n") || "- None"}
`;

  const trustSignalsSummary = `
Final verdict: ${deterministicVerdict}
Verdict reason: ${deterministicVerdictReason}
Signals:
- snippetCount: ${deterministicSignals.snippetCount}
- uniqueFileCount: ${deterministicSignals.uniqueFileCount}
- evidenceClaimCount: ${deterministicSignals.evidenceClaimCount}
- citationCount: ${deterministicSignals.citationCount}
- invalidCitationCount: ${deterministicSignals.invalidCitationCount}
- hasAssumptions: ${deterministicSignals.hasAssumptions}
- insufficientEvidence: ${deterministicSignals.insufficientEvidence}
Deterministic citation issues:
${deterministicCitationIssues.map((issue) => `- ${issue}`).join("\n") || "- None"}
`;

  const prompt = `
You are auditing another model's answer about a codebase.

Your job is not to answer the user directly.
Your job is to explain the trustworthiness verdict based only on the provided evidence and deterministic signals.

Check for:
- unsupported claims
- hallucinated citations
- overconfident conclusions
- reasoning gaps
- risky suggestions that could break existing behavior
- contradictions between the answer and evidence

User question:
${question}

Structured answer to audit:
${answerSummary}

Programmatic citation check:
${citationSummary || "- None"}

Deterministic trust signals:
${trustSignalsSummary}

Evidence snippets:
${evidence}

Return ONLY the exact sections below:

## Summary
<short audit summary>

## Supported Claims
- <claim supported by evidence>

## Unsupported Claims
- <claim not fully supported>

## Citation Issues
- <citation issue>

## Risky Suggestions
- <risky suggestion>

## Verdict Reason
<explain why the deterministic verdict is appropriate>

Important:
- Do not invent a different final verdict.
- If a list section has no items, write \`- None\`.
- Keep all claims grounded in the provided snippets and citation checks.
`;

  try {
    const completion = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      temperature: 0.1,
      max_completion_tokens: 800,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new Error("Audit model returned no content.");
    }

    return auditExplanationSchema.parse(parseAuditText(content));
  } catch (error) {
    throw new AppError(
      error instanceof Error
        ? `Failed to generate a structured audit: ${error.message}`
        : "Failed to generate a structured audit.",
      502,
      "AUDIT_GENERATION_FAILED",
    );
  }
}

function parseAuditText(text: string) {
  return {
    summary: readSectionBody(text, "Summary") || "No audit summary returned.",
    supportedClaims: parseListSection(readSectionBody(text, "Supported Claims")),
    unsupportedClaims: parseListSection(readSectionBody(text, "Unsupported Claims")),
    citationIssues: parseListSection(readSectionBody(text, "Citation Issues")),
    riskySuggestions: parseListSection(readSectionBody(text, "Risky Suggestions")),
    verdictReason:
      readSectionBody(text, "Verdict Reason") ||
      "No verdict explanation was returned by the audit model.",
  };
}

function readSectionBody(text: string, title: string) {
  const regex = new RegExp(
    `##\\s+${escapeRegExp(title)}\\s*\\n([\\s\\S]*?)(?=\\n##\\s+|$)`,
    "i",
  );
  return text.match(regex)?.[1]?.trim() ?? "";
}

function parseListSection(section: string) {
  return section
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim())
    .filter((line) => line && line.toLowerCase() !== "none");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}