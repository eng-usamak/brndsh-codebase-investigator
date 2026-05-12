# Codebase Investigator

Codebase Investigator is a Next.js application that lets a user paste a public GitHub repository URL, ingest the repository locally, and ask natural-language questions about the codebase.

The app retrieves relevant code snippets, generates a grounded answer, validates citations programmatically, and runs a separate audit pass so the user can judge how trustworthy the answer is.

## What the project does

The application is designed around a simple workflow:

1. Paste a public GitHub repository URL.
2. Index the repository locally.
3. Ask a question in plain English.
4. Review:
   - a structured answer
   - an independent audit
   - citation validation results
   - retrieved evidence snippets

This project focuses on grounded codebase investigation rather than general chat. The backend is built to prefer retrieved repository evidence over unsupported speculation.

## Core capabilities

- Public GitHub repository ingestion
- Local persisted repository index reuse across restarts
- Heuristic retrieval and snippet ranking
- Structured answer generation
- Separate audit generation
- Programmatic citation validation
- Deterministic trust signals and verdicts
- Dark single-page UI for investigation workflows

## Tech stack

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- Zod for validation
- GitHub archive downloads plus `tar` extraction for repository ingestion
- Google Gemini for grounded answer generation
- Groq for the secondary audit pass

## How it works

### High-level flow

```mermaid
flowchart TD
  user[User] --> ingestUi[IngestQuestionUI]
  ingestUi --> ingestRoute[POST_api_ingest]
  ingestRoute --> cloneRepo[CloneRepository]
  cloneRepo --> scanFiles[ReadAndFilterFiles]
  scanFiles --> persistedIndex[PersistedIndex]

  ingestUi --> askRoute[POST_api_ask]
  askRoute --> retrieve[RetrieveRelevantSnippets]
  retrieve --> answerModel[GenerateStructuredAnswer]
  answerModel --> citationCheck[ValidateCitationsAndTrust]
  citationCheck --> auditModel[GenerateAuditExplanation]
  auditModel --> uiResults[AnswerAuditAndEvidenceUI]
```

### Backend layers

- `app/api/ingest/route.ts`
  Validates input, reuses an existing local index when possible, otherwise clones and indexes a repository.

- `app/api/ask/route.ts`
  Retrieves snippets, generates an answer, validates citations, computes deterministic trust signals, and generates the audit response.

- `src/lib/repo/`
  Handles GitHub URL normalization, repository cloning, and filesystem scanning.

- `src/lib/search/indexer.ts`
  Stores indexed repositories locally, reloads them from disk, tokenizes questions, scores files, and builds snippets.

- `src/lib/ai/`
  Contains answer-generation and audit-generation adapters for Gemini and Groq.

- `src/lib/audit/`
  Contains citation validation and deterministic trust evaluation logic.

## Local setup

### Prerequisites

Make sure the following are available locally:

- Node.js 20+ recommended
- npm
- Internet access to:
  - GitHub
  - Google Gemini API
  - Groq API

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Create a `.env.local` file in the project root:

```bash
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key
# optional: override the default stable Gemini answer model
# GEMINI_MODEL=gemini-2.5-flash-lite
```

`GEMINI_API_KEY` and `GROQ_API_KEY` are required by `src/lib/env.ts`.
`GEMINI_MODEL` is optional and can be used to override the default stable answer-model fallback chain.

### 3. Start the development server

```bash
npm run dev
```

Then open:

- [http://localhost:3000](http://localhost:3000)

If port `3000` is already in use, Next.js may automatically start on another port such as `3001`.

### 4. Use the app

1. Paste a public GitHub repository URL.
2. Click `Index repo`.
3. Enter a question.
4. Click `Ask question`.
5. Review the answer, audit, citation checks, and snippets.

## Environment and storage behavior

The application stores working data in the operating system temp directory via `os.tmpdir()`.

At runtime it creates a `codebase-investigator` folder inside the temp directory and uses:

- `<os.tmpdir()>/codebase-investigator/repos/`
  Temporary shallow clones of ingested GitHub repositories.

- `<os.tmpdir()>/codebase-investigator/indexed-repos/`
  Temporary persisted index snapshots and the index manifest for the current runtime environment.

Important notes:

- Repository reuse is based on normalized GitHub URL.
- This storage is suitable for temporary runtime use, including serverless environments that provide a writable temp directory.
- It should be treated as ephemeral storage, not durable long-term persistence.
- Re-ingesting the same public repo can reuse the stored local index while the runtime storage still exists.
- Repository ingestion no longer depends on the `git` binary being installed in production; the app downloads GitHub repository archives directly.

## Scripts

Available npm scripts:

```bash
npm run dev
npm run build
npm run start
npm run lint
```

## API overview

### `POST /api/ingest`

Request:

```json
{
  "repoUrl": "https://github.com/psf/requests"
}
```

Behavior:

- Validates the GitHub URL
- Reuses an existing local index if available
- Otherwise clones and indexes the repository
- Returns repository metadata plus index summary

### `POST /api/ask`

Request:

```json
{
  "repoId": "repo_id_from_ingest",
  "question": "How are HTTP requests sent in this library?"
}
```

Behavior:

- Loads the indexed repo
- Retrieves relevant snippets
- Generates a structured answer
- Validates citations
- Computes deterministic trust signals
- Generates an audit explanation
- Returns answer, audit, citation checks, and snippets

## Important implementation details

### Retrieval

The current retrieval system is heuristic, not embedding-based.

It uses:

- normalized token matching
- short technical token support (`db`, `api`, `jwt`, `s3`, etc.)
- path and filename weighting
- low-signal file de-prioritization
- snippet extraction around the strongest local match

### Trust model

Trust is determined by both deterministic checks and a second-model explanation.

The backend currently evaluates:

- whether snippets were retrieved
- whether the answer includes evidence claims
- whether citations exist
- whether citations are valid against retrieved snippets and indexed files
- whether the answer declares assumptions or evidence gaps

The audit then explains that trust decision in a separate pass.

### Structured responses

The backend now returns structured answer and audit data rather than relying entirely on raw markdown strings.

This makes it easier to:

- present the UI more clearly
- validate responses
- downgrade weak or unsupported results
- evolve the trust system safely

## Current limitations

- Only public GitHub repositories are supported.
- Retrieval is heuristic and file/snippet based; it is not semantic/vector search.
- The local persisted index is suitable for local/single-instance usage, not a production multi-tenant database-backed deployment.
- Repositories are indexed with guardrails, so very large repositories may be rejected.
- Runtime repository storage now lives in the OS temp directory rather than the project root, which avoids production write-path issues like `/var/task/tmp`.

## Recommended developer workflow

For local development:

1. Run `npm run dev`
2. Use the UI to ingest a public repo
3. Ask a few representative questions
4. Check:
   - answer quality
   - audit verdicts
   - citation checks
   - retrieved snippet relevance
5. Run `npm run lint`

## Project structure

```text
app/
  api/
    ask/
    ingest/
  globals.css
  layout.tsx
  page.tsx

src/
  components/
  lib/
    ai/
    audit/
    repo/
    search/
    types/
```

## Future improvement ideas

- Semantic retrieval or embeddings-based ranking
- Better cross-file flow reconstruction
- Background ingestion jobs
- Explicit repository cleanup tools
- Better production persistence and multi-user support
- Richer audit presentation and confidence breakdowns

## License / usage note

This project clones and analyzes public GitHub repositories locally. Make sure you are comfortable with the storage and use of repository contents on your machine before using it with external repositories.
