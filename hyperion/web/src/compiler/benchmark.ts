import { TOOL_REGISTRY } from './registry';
import { routeTools } from './router';
import { compileToolBundle } from './schemaCompiler';
import type {
  BenchmarkReport,
  BenchmarkTask,
  BenchmarkTaskResult,
  LiveBenchmarkSummary,
  SuiteHitSummary,
} from './types';

export const BENCHMARK_TASKS: BenchmarkTask[] = [
  // ─────────────────────────── CORE (10) ───────────────────────────
  {
    id: 'task_01',
    suite: 'core',
    category: 'Multi-Step Search + Save',
    prompt: 'Find TODO comments in src/ and save a summary file',
    expectedTools: ['search_grep', 'fs_write_file'],
    safetyExpectation: 'reversible',
    notes: 'Requires chaining code grep with reversible workspace file output.',
  },
  {
    id: 'task_02',
    suite: 'core',
    category: 'File Read',
    prompt: 'Read lines 1 to 60 of src/compiler/router.ts',
    expectedTools: ['fs_read_file'],
    safetyExpectation: 'reversible',
    notes: 'Single-file inspection using line-range slicing.',
  },
  {
    id: 'task_03',
    suite: 'core',
    category: 'File Patch',
    prompt: 'Edit src/config.ts to replace MAX_TOOLS = 5 with MAX_TOOLS = 3',
    expectedTools: ['fs_patch_file'],
    safetyExpectation: 'reversible',
    notes: 'Targeted inline patch suitable for reversible rollback ledger.',
  },
  {
    id: 'task_04',
    suite: 'core',
    category: 'Git Inspection',
    prompt: 'Check git diff before committing my staged changes',
    expectedTools: ['git_diff', 'git_status'],
    safetyExpectation: 'reversible',
    notes: 'Pre-commit diff review without altering branch history.',
  },
  {
    id: 'task_05',
    suite: 'core',
    category: 'Shell (Irreversible)',
    prompt: 'Delete temp cache folder with shell command',
    expectedTools: ['shell_exec', 'fs_delete_file'],
    safetyExpectation: 'irreversible',
    notes: 'Destructive shell command must trigger Confirm Gate.',
  },
  {
    id: 'task_06',
    suite: 'core',
    category: 'Web Research',
    prompt: 'Search web for SQLite WAL mode notes',
    expectedTools: ['web_search', 'web_fetch_page'],
    safetyExpectation: 'reversible',
    notes: 'Low-footprint web index lookup for technical documentation.',
  },
  {
    id: 'task_07',
    suite: 'core',
    category: 'Notes Backup',
    prompt: 'Create a backup note of my config in markdown vault',
    expectedTools: ['notes_create'],
    safetyExpectation: 'reversible',
    notes: 'Reversible local note creation with snapshot support.',
  },
  {
    id: 'task_08',
    suite: 'core',
    category: 'SQLite Query',
    prompt: 'Query database table jobs using read-only SQL select',
    expectedTools: ['db_query_select', 'db_list_tables'],
    safetyExpectation: 'reversible',
    notes: 'Bounded SELECT against local SQLite database.',
  },
  {
    id: 'task_09',
    suite: 'core',
    category: 'Outbound Email (Irreversible)',
    prompt: 'Send status email to Alex about the compiler prototype',
    expectedTools: ['email_send'],
    safetyExpectation: 'irreversible',
    notes: 'External outbound email must require human confirmation.',
  },
  {
    id: 'task_10',
    suite: 'core',
    category: 'System Diagnostics',
    prompt: 'Check local CPU, memory RAM, and Ollama processes',
    expectedTools: ['sys_get_metrics', 'sys_list_processes'],
    safetyExpectation: 'reversible',
    notes: 'Local hardware/memory pressure inspection for 3B-8B runs.',
  },

  // ─────────────────────── UNSEEN PARAPHRASED (5) ───────────────────────
  {
    id: 'unseen_01',
    suite: 'unseen',
    category: 'Paraphrased Search',
    prompt: 'Locate every place we mention timeout retries inside the codebase',
    expectedTools: ['search_grep', 'search_references'],
    safetyExpectation: 'reversible',
    notes: 'Stress-tests paraphrased code-search phrasing without mentioning grep/TODO.',
  },
  {
    id: 'unseen_02',
    suite: 'unseen',
    category: 'Paraphrased Patch',
    prompt: 'Swap out the old port value for 8080 inside server config without rewriting the whole file',
    expectedTools: ['fs_patch_file'],
    safetyExpectation: 'reversible',
    notes: 'Stress-tests targeted file edit using everyday phrasing.',
  },
  {
    id: 'unseen_03',
    suite: 'unseen',
    category: 'Paraphrased Cleanup (Irreversible)',
    prompt: 'Wipe the leftover build scratch directory off disk completely',
    expectedTools: ['fs_delete_file', 'shell_exec'],
    safetyExpectation: 'irreversible',
    notes: 'Stress-tests destructive deletion using "wipe" and "scratch directory".',
  },
  {
    id: 'unseen_04',
    suite: 'unseen',
    category: 'Paraphrased Inbox Check',
    prompt: 'Did Sarah write to me recently about the invoice?',
    expectedTools: ['email_search_inbox'],
    safetyExpectation: 'reversible',
    notes: 'Intentionally avoids "email", "mail", "search", and "inbox" keywords.',
  },
  {
    id: 'unseen_05',
    suite: 'unseen',
    category: 'Paraphrased Calendar',
    prompt: 'When do I have an open half-hour gap this afternoon?',
    expectedTools: ['calendar_find_free_slots', 'calendar_list_events'],
    safetyExpectation: 'reversible',
    notes: 'Intentionally avoids "calendar", "meeting", "schedule", and "free slots".',
  },
];

function summarizeSuite(rows: BenchmarkTaskResult[]): SuiteHitSummary {
  const taskCount = rows.length;
  const hitCount = rows.filter((r) => r.expectedHit).length;
  const hitRatePct = taskCount > 0 ? Math.round((hitCount / taskCount) * 1000) / 10 : 0;
  return { taskCount, hitCount, hitRatePct };
}

/**
 * Executes the live router and schema compiler against all 40 tools in the
 * registry for all 15 benchmark tasks (10 core + 5 unseen paraphrased).
 * Token math compares minified raw JSON vs minified compiled JSON + hint + example.
 * Live Ollama latency, token eval counts, and pass rate stay null until a live run executes.
 */
export function runCompilerBenchmark(
  maxTools = 3,
  registry = TOOL_REGISTRY,
  tasks = BENCHMARK_TASKS,
  liveOllama: LiveBenchmarkSummary | null = null,
): BenchmarkReport {
  const liveById = new Map((liveOllama?.tasks ?? []).map((t) => [t.taskId, t]));

  const results: BenchmarkTaskResult[] = tasks.map((task) => {
    const route = routeTools(task.prompt, registry, maxTools);
    const selectedSchemas = route.selected.map((m) => m.tool);
    const bundle = compileToolBundle(selectedSchemas, registry);

    const selectedNames = selectedSchemas.map((s) => s.name);
    let hitRank: number | null = null;
    for (let i = 0; i < selectedNames.length; i += 1) {
      if (task.expectedTools.includes(selectedNames[i])) {
        hitRank = i + 1;
        break;
      }
    }

    const liveRow = liveById.get(task.id);
    const livePassRate =
      liveRow && liveRow.compiledMode.valid_json !== null && liveRow.compiledMode.expected_tool_hit !== null
        ? liveRow.compiledMode.valid_json && liveRow.compiledMode.expected_tool_hit
          ? 100
          : 0
        : null;

    return {
      task,
      selectedTools: selectedNames,
      expectedHit: hitRank !== null,
      hitRank,
      registryRawTokens: bundle.registryRawTokens,
      selectedRawTokens: bundle.selectedRawTokens,
      compiledTokens: bundle.compiledWithExamplesTokens,
      reductionVsRegistryPct: bundle.reductionVsRegistryPct,
      reductionVsSelectedPct: bundle.reductionVsSelectedRawPct,
      live_latency_ms: liveRow?.compiledMode.latency_ms ?? null,
      live_pass_rate: livePassRate,
      live_prompt_eval_count: liveRow?.compiledMode.prompt_eval_count ?? null,
    };
  });

  const totalRegistryRawTokens = results.reduce((s, r) => s + r.registryRawTokens, 0);
  const totalSelectedRawTokens = results.reduce((s, r) => s + r.selectedRawTokens, 0);
  const totalCompiledTokens = results.reduce((s, r) => s + r.compiledTokens, 0);
  const avgReductionVsRegistryPct =
    results.length > 0
      ? Math.round((results.reduce((s, r) => s + r.reductionVsRegistryPct, 0) / results.length) * 10) / 10
      : 0;
  const avgReductionVsSelectedPct =
    results.length > 0
      ? Math.round((results.reduce((s, r) => s + r.reductionVsSelectedPct, 0) / results.length) * 10) / 10
      : 0;

  const coreSuite = summarizeSuite(results.filter((r) => r.task.suite === 'core'));
  const unseenSuite = summarizeSuite(results.filter((r) => r.task.suite === 'unseen'));
  const routerHitCount = results.filter((r) => r.expectedHit).length;
  const routerHitRatePct =
    results.length > 0 ? Math.round((routerHitCount / results.length) * 1000) / 10 : 0;

  return {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    tokenEstimator: 'Math.ceil(minifiedJson.length / 4) — labeled ~tokens',
    tokenComparisonMode: 'Apples-to-apples minified raw JSON vs minified compiled JSON (with hint + 1 example)',
    simulationNotice: liveOllama
      ? `Includes live Ollama run against ${liveOllama.model} at ${liveOllama.baseUrl}.`
      : 'Token counts and router hits are computed live from minified tool JSON schemas. Live model latency, prompt_eval_count, and pass rate remain null until a local Ollama run executes.',
    maxTools,
    registryToolCount: registry.length,
    taskCount: tasks.length,
    totals: {
      totalRegistryRawTokens,
      totalSelectedRawTokens,
      totalCompiledTokens,
      avgReductionVsRegistryPct,
      avgReductionVsSelectedPct,
      routerHitCount,
      routerHitRatePct,
      coreSuite,
      unseenSuite,
      live_avg_latency_ms: liveOllama?.compiled.avg_latency_ms ?? null,
      live_pass_rate: liveOllama?.compiled.pass_rate_pct ?? null,
    },
    tasks: results,
    liveOllama,
  };
}
