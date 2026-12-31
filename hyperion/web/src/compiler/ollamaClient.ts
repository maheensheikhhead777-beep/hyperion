import { routeTools } from './router';
import { compileToolBundle } from './schemaCompiler';
import type {
  BenchmarkTask,
  CompiledTool,
  LiveBenchmarkSummary,
  LiveTaskComparison,
  OllamaRunMetrics,
  ToolSchema,
} from './types';
import { validateToolCall } from './validator';

export interface OllamaConnectionResult {
  ok: boolean;
  baseUrl: string;
  models: string[];
  error?: string;
  hint?: string;
}

export interface LiveBenchmarkProgress {
  completedSteps: number;
  totalSteps: number;
  currentTaskId: string;
  currentMode: 'raw' | 'compiled';
}

interface OllamaGenerateResponse {
  response?: string;
  prompt_eval_count?: number;
  eval_count?: number;
  total_duration?: number;
}

export const DEFAULT_OLLAMA_URL = 'http://localhost:11434';
export const SUGGESTED_OLLAMA_MODELS = ['llama3.2:3b', 'qwen2.5-coder:7b', 'qwen2.5:3b', 'mistral:7b'];

function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return DEFAULT_OLLAMA_URL;
  return trimmed.replace(/\/+$/, '');
}

function formatOllamaNetworkError(err: unknown): { error: string; hint: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const hint = 'Start local Ollama with: OLLAMA_ORIGINS="*" ollama serve';
  if (/failed to fetch|networkerror|load failed|cors/i.test(msg)) {
    return {
      error: 'Cannot reach local Ollama (server stopped or blocked by browser CORS).',
      hint,
    };
  }
  return {
    error: msg || 'Ollama request failed.',
    hint,
  };
}

/**
 * Checks connectivity to a local Ollama server via GET /api/tags and returns
 * the list of installed model tags.
 */
export async function testOllamaConnection(rawBaseUrl: string): Promise<OllamaConnectionResult> {
  const baseUrl = normalizeBaseUrl(rawBaseUrl);
  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      return {
        ok: false,
        baseUrl,
        models: [],
        error: `Ollama responded with HTTP ${res.status}.`,
        hint: 'Start local Ollama with: OLLAMA_ORIGINS="*" ollama serve',
      };
    }

    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const models = Array.isArray(data.models)
      ? data.models.map((m) => m.name).filter((name): name is string => typeof name === 'string' && name.length > 0)
      : [];

    return { ok: true, baseUrl, models };
  } catch (err) {
    const formatted = formatOllamaNetworkError(err);
    return {
      ok: false,
      baseUrl,
      models: [],
      error: formatted.error,
      hint: formatted.hint,
    };
  }
}

export function buildRawModePrompt(taskPrompt: string, registry: ToolSchema[]): string {
  const minifiedRegistry = JSON.stringify(
    registry.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.parameters,
    })),
  );
  return [
    'Select exactly one tool to satisfy the user request.',
    'Return ONLY a single JSON object shaped as {"tool":"<name>","args":{...}} with no extra prose.',
    `TOOLS: ${minifiedRegistry}`,
    `USER: ${taskPrompt}`,
  ].join('\n');
}

export function buildCompiledModePrompt(taskPrompt: string, compiledTools: CompiledTool[]): string {
  const schemaLines = compiledTools.map((c) => c.compiledJson).join('\n');
  const exampleLines = compiledTools.map((c) => c.exampleJson).join('\n');
  return [
    'Select exactly one tool from TOOLS below.',
    'Return ONLY a single JSON object shaped as {"tool":"<name>","args":{...}} with no extra prose.',
    'TOOLS:',
    schemaLines,
    'EXAMPLES:',
    exampleLines,
    `USER: ${taskPrompt}`,
  ].join('\n');
}

async function runSingleGenerate(
  baseUrl: string,
  model: string,
  prompt: string,
  activeTools: ToolSchema[],
  expectedTools: string[],
  signal?: AbortSignal,
): Promise<OllamaRunMetrics> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: { temperature: 0 },
      }),
      signal,
    });

    const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);

    if (!res.ok) {
      return {
        latency_ms: elapsedMs,
        prompt_eval_count: null,
        eval_count: null,
        valid_json: null,
        expected_tool_hit: null,
        returned_tool: null,
        raw_output: null,
        error: `HTTP ${res.status} from /api/generate`,
      };
    }

    const data = (await res.json()) as OllamaGenerateResponse;
    const rawOutput = typeof data.response === 'string' ? data.response : '';
    const validation = validateToolCall(rawOutput, activeTools);
    const returnedTool = validation.parsedCall?.tool ?? validation.matchedTool?.name ?? null;
    const expectedHit = returnedTool ? expectedTools.includes(returnedTool) : false;

    return {
      latency_ms: elapsedMs,
      prompt_eval_count: typeof data.prompt_eval_count === 'number' ? data.prompt_eval_count : null,
      eval_count: typeof data.eval_count === 'number' ? data.eval_count : null,
      valid_json: validation.valid,
      expected_tool_hit: expectedHit,
      returned_tool: returnedTool,
      raw_output: rawOutput,
      error: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      latency_ms: null,
      prompt_eval_count: null,
      eval_count: null,
      valid_json: null,
      expected_tool_hit: null,
      returned_tool: null,
      raw_output: null,
      error: msg,
    };
  }
}

function avgNumber(values: Array<number | null>): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

function pctTrue(values: Array<boolean | null>): number | null {
  const bools = values.filter((v): v is boolean => typeof v === 'boolean');
  if (bools.length === 0) return null;
  const hits = bools.filter(Boolean).length;
  return Math.round((hits / bools.length) * 1000) / 10;
}

/**
 * A call passes only when it is valid JSON AND picks an expected tool.
 * Tasks with no usable response (network/HTTP errors) are excluded.
 */
function pctPassed(metrics: Array<{ valid_json: boolean | null; expected_tool_hit: boolean | null }>): number | null {
  const evaluated = metrics.filter((m) => typeof m.valid_json === 'boolean' && typeof m.expected_tool_hit === 'boolean');
  if (evaluated.length === 0) return null;
  const passed = evaluated.filter((m) => m.valid_json && m.expected_tool_hit).length;
  return Math.round((passed / evaluated.length) * 1000) / 10;
}

/**
 * Executes selected benchmark tasks against a live local Ollama instance,
 * comparing Raw (all 40 minified schemas) vs. Hyperion (Top-K compiled schemas).
 */
export async function runLiveOllamaBenchmark(params: {
  baseUrl: string;
  model: string;
  tasks: BenchmarkTask[];
  maxTools: number;
  registry: ToolSchema[];
  onProgress?: (progress: LiveBenchmarkProgress) => void;
  signal?: AbortSignal;
}): Promise<LiveBenchmarkSummary> {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const totalSteps = params.tasks.length * 2;
  let completedSteps = 0;
  const results: LiveTaskComparison[] = [];

  for (const task of params.tasks) {
    if (params.signal?.aborted) break;

    params.onProgress?.({
      completedSteps,
      totalSteps,
      currentTaskId: task.id,
      currentMode: 'raw',
    });

    const rawPrompt = buildRawModePrompt(task.prompt, params.registry);
    const rawMode = await runSingleGenerate(
      baseUrl,
      params.model,
      rawPrompt,
      params.registry,
      task.expectedTools,
      params.signal,
    );
    completedSteps += 1;

    if (params.signal?.aborted) break;

    params.onProgress?.({
      completedSteps,
      totalSteps,
      currentTaskId: task.id,
      currentMode: 'compiled',
    });

    const route = routeTools(task.prompt, params.registry, params.maxTools);
    const selectedSchemas = route.selected.map((m) => m.tool);
    const bundle = compileToolBundle(selectedSchemas, params.registry);
    const compiledPrompt = buildCompiledModePrompt(task.prompt, bundle.tools);

    const compiledMode = await runSingleGenerate(
      baseUrl,
      params.model,
      compiledPrompt,
      selectedSchemas,
      task.expectedTools,
      params.signal,
    );
    completedSteps += 1;

    results.push({
      taskId: task.id,
      suite: task.suite,
      prompt: task.prompt,
      rawMode,
      compiledMode,
    });
  }

  return {
    baseUrl,
    model: params.model,
    maxTools: params.maxTools,
    completedAt: new Date().toISOString(),
    taskCount: results.length,
    raw: {
      avg_latency_ms: avgNumber(results.map((r) => r.rawMode.latency_ms)),
      avg_prompt_eval_count: avgNumber(results.map((r) => r.rawMode.prompt_eval_count)),
      valid_json_rate_pct: pctTrue(results.map((r) => r.rawMode.valid_json)),
      tool_hit_rate_pct: pctTrue(results.map((r) => r.rawMode.expected_tool_hit)),
      pass_rate_pct: pctPassed(results.map((r) => r.rawMode)),
    },
    compiled: {
      avg_latency_ms: avgNumber(results.map((r) => r.compiledMode.latency_ms)),
      avg_prompt_eval_count: avgNumber(results.map((r) => r.compiledMode.prompt_eval_count)),
      valid_json_rate_pct: pctTrue(results.map((r) => r.compiledMode.valid_json)),
      tool_hit_rate_pct: pctTrue(results.map((r) => r.compiledMode.expected_tool_hit)),
      pass_rate_pct: pctPassed(results.map((r) => r.compiledMode)),
    },
    tasks: results,
  };
}
