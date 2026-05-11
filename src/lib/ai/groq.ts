import Groq from "groq-sdk";
import { env } from "@/lib/env";
import type { CitationCheckResult, CodeSnippet } from "@/lib/types/investigation";

const groq = new Groq({
  apiKey: env.GROQ_API_KEY,
});

type GenerateAuditInput = {
  question: string;
  answer: string;
  snippets: CodeSnippet[];
  citationChecks: CitationCheckResult[];
};

export async function generateAudit({
  question,
  answer,
  snippets,
  citationChecks,
}: GenerateAuditInput): Promise<string> {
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

  const prompt = `
You are auditing another model's answer about a codebase.

Your job is not to answer the user directly.
Your job is to review whether the answer is trustworthy based only on the provided evidence.

Check for:
- unsupported claims
- hallucinated citations
- overconfident conclusions
- reasoning gaps
- risky suggestions that could break existing behavior
- contradictions between the answer and evidence

User question:
${question}

Answer to audit:
${answer}

Programmatic citation check:
${citationSummary || "No citations found."}

Evidence snippets:
${evidence}

Return the audit in this exact format:

## Audit Summary
<short summary>

## Supported Claims
- <claim supported by evidence>

## Unsupported or Weak Claims
- <claim not fully supported, or "None found">

## Citation Issues
- <citation issue, or "None found">

## Risky Suggestions
- <risky suggestion, or "None found">

## Verdict
<trustworthy | partially_trustworthy | not_trustworthy>
`;

  const completion = await groq.chat.completions.create({
    model: "llama-3.1-8b-instant",
    temperature: 0.1,
    max_completion_tokens: 700,
    messages: [
      {
        role: "user",
        content: prompt,
      },
    ],
  });

  return completion.choices[0]?.message?.content ?? "Audit failed to generate.";
}