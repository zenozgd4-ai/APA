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

/** One set of values for the places left to fill, to try the prompt on. */
export type TestCase = {
  values: Record<string, string>;
  /** What the answer should hold, when it can be told in advance. */
  expected: string;
};

export type PromptSpec = {
  locale: Locale;
  task: string;
  /** What the person said about their situation, by question. */
  details?: Record<string, string>;
  /** Values for the {{places}} of a prompt used again and again. The first ones are the studio's. */
  cases?: TestCase[];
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

export type GaugeId = "clarity" | "assembly" | "reliability" | "load";

/** One thing the engine inspects. Every gauge is the weighted share of its checks. */
export type ScoreCheck = {
  id: string;
  gauge: GaugeId;
  label: string;
  passed: boolean;
  weight: number;
  /** Failing checks that share a repair are listed once. */
  repair: string;
};

export type Repair = {
  id: string;
  gauge: GaugeId;
  title: string;
  hint: string;
  action: string;
  /** Points the quality score gains once this is repaired. */
  gain: number;
  patch?: Partial<PromptSpec>;
  /** Id of the field to edit after the patch. */
  focus?: string;
};

export type PromptScore = {
  total: number;
  gauges: Record<GaugeId, number>;
  tokens: number;
  checks: ScoreCheck[];
  repairs: Repair[];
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
  /** Only when the prompt holds links: the pages the model opened, and the ones it did not. */
  pages?: { read: string[]; unread: string[] };
};
