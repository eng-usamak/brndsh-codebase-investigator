export type RepoInfo = {
  id: string;
  url: string;
  normalizedUrl: string;
  owner: string;
  name: string;
  defaultBranch?: string;
  localPath: string;
  indexedAt: string;
  commitSha?: string;
};

export type CodeFileKind = "source" | "support";

export type CodeFile = {
  path: string;
  content: string;
  totalLines: number;
  totalBytes: number;
  kind: CodeFileKind;
};

export type CodeSnippet = {
  filePath: string;
  startLine: number;
  endLine: number;
  content: string;
  score?: number;
  matchedTerms?: string[];
};

export type Citation = {
  filePath: string;
  startLine: number;
  endLine: number;
};

export type AnswerEvidence = {
  claim: string;
  citations: Citation[];
};

export type InvestigationAnswer = {
  summary: string;
  evidence: AnswerEvidence[];
  assumptions: string[];
  suggestedImprovements: string[];
  citations: Citation[];
};

export type DeterministicTrustSignals = {
  snippetCount: number;
  uniqueFileCount: number;
  evidenceClaimCount: number;
  citationCount: number;
  invalidCitationCount: number;
  hasAssumptions: boolean;
  insufficientEvidence: boolean;
};

export type CitationCheckResult = {
  citation: Citation;
  isValid: boolean;
  reason?: string;
};

export type AuditResult = {
  summary: string;
  supportedClaims: string[];
  unsupportedClaims: string[];
  citationIssues: string[];
  riskySuggestions: string[];
  verdictReason: string;
  deterministicSignals: DeterministicTrustSignals;
  finalVerdict: "trustworthy" | "partially_trustworthy" | "not_trustworthy";
};

export type AskResponse = {
  answer: InvestigationAnswer;
  audit: AuditResult;
  citationChecks: CitationCheckResult[];
  snippets: CodeSnippet[];
};

export type IngestIndexSummary = {
  fileCount: number;
  totalLines: number;
  totalBytes: number;
  reusedExistingIndex: boolean;
};

export type IngestResponse = {
  repo: RepoInfo;
  index: IngestIndexSummary;
};