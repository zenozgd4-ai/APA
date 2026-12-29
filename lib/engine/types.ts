export type Locale = "en" | "fr";

export type TechniqueId =
  | "cot"
  | "fewShot"
  | "role"
  | "chaining"
  | "tot"
  | "selfConsistency"
  | "constraints"
  | "structured"
  | "meta"
  | "rag";

export type OutputFormat = "free" | "markdown" | "list" | "table" | "json";

export type TaskKind =
  | "reasoning"
  | "analysis"
  | "extraction"
  | "writing"
  | "classification"
  | "factual"
  | "general";

export type FewShotExample = {
  id: string;
  input: string;
  output: string;
};

export type SourceDoc = {
  id: string;
  title: string;
  body: string;
};

export type PromptSpec = {
  locale: Locale;
  task: string;
  role: string;
  techniques: TechniqueId[];
  examples: FewShotExample[];
  documents: SourceDoc[];
  constraints: string[];
  outputFormat: OutputFormat;
  jsonSchema: string;
  totBranches: number;
  consistencyRuns: number;
};

export type ScoreCheck = {
  id: string;
  label: string;
  passed: boolean;
  weight: number;
  hint: string;
};

export type PromptScore = {
  total: number;
  checks: ScoreCheck[];
  kind: TaskKind;
};

export type ChainStep = {
  id: string;
  title: string;
  instruction: string;
};

export type AssembledChainStep = ChainStep & {
  prompt: string;
};

export type RunMode = "live" | "sample";

export type RunResult = {
  mode: RunMode;
  provider: string | null;
  text: string;
};
