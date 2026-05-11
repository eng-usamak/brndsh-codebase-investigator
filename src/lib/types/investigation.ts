export type RepoInfo = {
  id: string;
  url: string;
  owner: string;
  name: string;
  defaultBranch?: string;
  localPath: string;
  indexedAt: string;
};

export type CodeFile = {
  path: string;
  content: string;
  totalLines: number;
};

export type CodeSnippet = {
  filePath: string;
  startLine: number;
  endLine: number;
  content: string;
};

export type Citation = {
  filePath: string;
  startLine: number;
  endLine: number;
};

export type InvestigationAnswer = {
  answer: string;
  citations: Citation[];
  assumptions: string[];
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
  riskySuggestions: string[];
  citationChecks: CitationCheckResult[];
  finalVerdict: "trustworthy" | "partially_trustworthy" | "not_trustworthy";
};

export type AskResponse = {
  answer: InvestigationAnswer;
  audit: AuditResult;
};