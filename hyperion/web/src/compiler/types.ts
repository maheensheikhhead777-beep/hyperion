export type SafetyClass = 'reversible' | 'irreversible';

export type ToolDomain =
  | 'files'
  | 'git'
  | 'search'
  | 'shell'
  | 'web'
  | 'notes'
  | 'database'
  | 'email'
  | 'calendar'
  | 'system';

export type JsonSchemaType = 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';

export interface JsonSchemaProperty {
  type: JsonSchemaType;
  description?: string;
  enum?: Array<string | number | boolean>;
  default?: unknown;
  items?: {
    type: JsonSchemaType;
    description?: string;
    enum?: Array<string | number | boolean>;
  };
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  examples?: unknown[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
}

export interface RawToolParameters {
  type: 'object';
  description?: string;
  properties: Record<string, JsonSchemaProperty>;
  required: string[];
  additionalProperties?: boolean;
}

export interface ToolTags {
  domain: ToolDomain;
  verbs: string[];
  nouns: string[];
  keywords: string[];
}

export interface ToolSchema {
  name: string;
  description: string;
  hint?: string;
  server: string;
  safetyClass: SafetyClass;
  irreversibleReason?: string;
  tags: ToolTags;
  parameters: RawToolParameters;
  sampleArgs: Record<string, unknown>;
}

export interface RouteScoreBreakdown {
  verbMatches: string[];
  nounMatches: string[];
  domainMatch: boolean;
  keywordMatches: string[];
  paramMatches: string[];
  nameMatches: string[];
  descMatches: string[];
}

export interface RouteMatch {
  tool: ToolSchema;
  score: number;
  normalizedScore: number;
  matchedTerms: string[];
  breakdown: RouteScoreBreakdown;
}

export interface RouteResult {
  query: string;
  maxTools: number;
  scannedCount: number;
  selected: RouteMatch[];
  allRanked: RouteMatch[];
  queryTokens: string[];
}

export interface CompiledParamSpec {
  type: string;
  required?: boolean;
  enum?: Array<string | number | boolean>;
  items?: string;
}

export interface CompiledSchemaPayload {
  tool: string;
  hint: string;
  safety: SafetyClass;
  args: Record<string, string | CompiledParamSpec>;
  required: string[];
}

export interface CompiledTool {
  name: string;
  domain: ToolDomain;
  safetyClass: SafetyClass;
  hint: string;
  rawObject: {
    name: string;
    description: string;
    inputSchema: RawToolParameters;
  };
  compiledObject: CompiledSchemaPayload;
  exampleCall: {
    tool: string;
    args: Record<string, unknown>;
  };
  /** Pretty-printed raw schema for readable UI inspection only (not used in token math). */
  rawJson: string;
  /** Minified raw schema used for apples-to-apples token comparison. */
  rawMinifiedJson: string;
  /** Minified compiled schema including short disambiguation hint. */
  compiledJson: string;
  /** Minified 1-shot example call. */
  exampleJson: string;
  compiledWithExampleJson: string;
  /** Computed from minified rawJson. */
  rawTokens: number;
  /** Computed from minified compiledJson (includes hint tokens). */
  compiledTokens: number;
  /** Computed from minified exampleJson. */
  exampleTokens: number;
  /** compiledTokens + exampleTokens (minified). */
  compiledTotalTokens: number;
  savedTokens: number;
  reductionPct: number;
}

export interface CompiledBundleSummary {
  tools: CompiledTool[];
  /** Pretty-printed full registry JSON for display if needed. */
  registryRawJson: string;
  /** Minified full registry JSON used for apples-to-apples token math. */
  registryRawMinifiedJson: string;
  /** Computed from minified registryRawMinifiedJson. */
  registryRawTokens: number;
  /** Sum of minified selected raw tool tokens. */
  selectedRawTokens: number;
  compiledOnlyTokens: number;
  compiledWithExamplesTokens: number;
  savedVsRegistryTokens: number;
  reductionVsRegistryPct: number;
  savedVsSelectedRawTokens: number;
  reductionVsSelectedRawPct: number;
}

export type ValidationIssueCode =
  | 'EMPTY_OUTPUT'
  | 'INVALID_JSON'
  | 'NOT_AN_OBJECT'
  | 'MISSING_TOOL_NAME'
  | 'UNKNOWN_TOOL'
  | 'MISSING_ARGS'
  | 'ARGS_NOT_OBJECT'
  | 'MISSING_REQUIRED_FIELD'
  | 'TYPE_MISMATCH'
  | 'ENUM_MISMATCH';

export interface ValidationIssue {
  code: ValidationIssueCode;
  field?: string;
  expected?: string;
  received?: string;
  message: string;
}

export interface ParsedToolCall {
  tool: string;
  args: Record<string, unknown>;
}

export interface DiffLine {
  type: 'context' | 'removed' | 'added';
  lineNumberBefore?: number;
  lineNumberAfter?: number;
  text: string;
}

export interface RollbackSnapshot {
  id: string;
  toolName: string;
  targetPath: string;
  createdAt: string;
  status: 'applied' | 'rolled_back';
  summary: string;
  beforeContent: string;
  afterContent: string;
  diff: DiffLine[];
}

export interface ConfirmGatePayload {
  id: string;
  toolName: string;
  safetyClass: 'irreversible';
  reason: string;
  summary: string;
  args: Record<string, unknown>;
  status: 'pending' | 'approved' | 'cancelled';
}

export interface ValidationResult {
  valid: boolean;
  extractedFromFence: boolean;
  parsedCall?: ParsedToolCall;
  matchedTool?: ToolSchema;
  issues: ValidationIssue[];
  retryPrompt?: string;
  snapshot?: RollbackSnapshot;
  confirmGate?: ConfirmGatePayload;
  mode: 'error' | 'reversible_snapshot' | 'irreversible_gate';
}

export type BenchmarkSuite = 'core' | 'unseen';

export interface BenchmarkTask {
  id: string;
  suite: BenchmarkSuite;
  category: string;
  prompt: string;
  expectedTools: string[];
  safetyExpectation: SafetyClass;
  notes: string;
}

export interface OllamaRunMetrics {
  latency_ms: number | null;
  prompt_eval_count: number | null;
  eval_count: number | null;
  valid_json: boolean | null;
  expected_tool_hit: boolean | null;
  returned_tool: string | null;
  raw_output: string | null;
  error: string | null;
}

export interface LiveTaskComparison {
  taskId: string;
  suite: BenchmarkSuite;
  prompt: string;
  rawMode: OllamaRunMetrics;
  compiledMode: OllamaRunMetrics;
}

export interface LiveBenchmarkSummary {
  baseUrl: string;
  model: string;
  maxTools: number;
  completedAt: string;
  taskCount: number;
  raw: {
    avg_latency_ms: number | null;
    avg_prompt_eval_count: number | null;
    valid_json_rate_pct: number | null;
    tool_hit_rate_pct: number | null;
    pass_rate_pct: number | null;
  };
  compiled: {
    avg_latency_ms: number | null;
    avg_prompt_eval_count: number | null;
    valid_json_rate_pct: number | null;
    tool_hit_rate_pct: number | null;
    pass_rate_pct: number | null;
  };
  tasks: LiveTaskComparison[];
}

export interface BenchmarkTaskResult {
  task: BenchmarkTask;
  selectedTools: string[];
  expectedHit: boolean;
  hitRank: number | null;
  registryRawTokens: number;
  selectedRawTokens: number;
  compiledTokens: number;
  reductionVsRegistryPct: number;
  reductionVsSelectedPct: number;
  live_latency_ms: number | null;
  live_pass_rate: number | null;
  live_prompt_eval_count: number | null;
}

export interface SuiteHitSummary {
  taskCount: number;
  hitCount: number;
  hitRatePct: number;
}

export interface BenchmarkReport {
  schemaVersion: string;
  generatedAt: string;
  tokenEstimator: string;
  tokenComparisonMode: string;
  simulationNotice: string;
  maxTools: number;
  registryToolCount: number;
  taskCount: number;
  totals: {
    totalRegistryRawTokens: number;
    totalSelectedRawTokens: number;
    totalCompiledTokens: number;
    avgReductionVsRegistryPct: number;
    avgReductionVsSelectedPct: number;
    routerHitCount: number;
    routerHitRatePct: number;
    coreSuite: SuiteHitSummary;
    unseenSuite: SuiteHitSummary;
    live_avg_latency_ms: number | null;
    live_pass_rate: number | null;
  };
  tasks: BenchmarkTaskResult[];
  liveOllama: LiveBenchmarkSummary | null;
}
