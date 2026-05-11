import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "@/lib/env";
import type { CodeSnippet } from "@/lib/types/investigation";

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);

const model = genAI.getGenerativeModel({
  model: "gemini-2.5-flash",
  generationConfig: {
    temperature: 0.2,
    maxOutputTokens: 700,
  },
});

type GenerateAnswerInput = {
  question: string;
  snippets: CodeSnippet[];
};

export async function generateGroundedAnswer({
  question,
  snippets,
}: GenerateAnswerInput): Promise<string> {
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
- Keep the answer practical and specific.
- Cite evidence using this exact format: \`file/path.ts:12-34\`.
- Separate confirmed facts from assumptions.
- If suggesting improvements, explain what existing behavior could be affected.
- Do not cite line ranges that are not present in the snippets.

User question:
${question}

Available code evidence:
${evidence}

Return your answer in this format:

## Answer
<direct answer>

## Evidence
- <claim> — \`file/path.ts:line-start-line-end\`

## Assumptions / Gaps
- <anything uncertain or missing>
`;

  const result = await model.generateContent(prompt);
  return result.response.text();
}