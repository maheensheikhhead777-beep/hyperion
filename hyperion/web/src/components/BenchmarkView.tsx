import { useMemo, useRef, useState } from 'react';
import { Download, Play, Square, Wifi } from 'lucide-react';
import { BENCHMARK_TASKS, runCompilerBenchmark } from '../compiler/benchmark';
import {
  DEFAULT_OLLAMA_URL,
  type LiveBenchmarkProgress,
  type OllamaConnectionResult,
  runLiveOllamaBenchmark,
  SUGGESTED_OLLAMA_MODELS,
  testOllamaConnection,
} from '../compiler/ollamaClient';
import { TOOL_REGISTRY } from '../compiler/registry';
import { formatPct, formatTokens } from '../compiler/tokens';
import type { BenchmarkReport, BenchmarkSuite, LiveBenchmarkSummary } from '../compiler/types';
import { CopyButton } from './CopyButton';

export function BenchmarkView() {
  const [maxTools, setMaxTools] = useState(3);
  const [suiteFilter, setSuiteFilter] = useState<'all' | BenchmarkSuite>('all');
  const [report, setReport] = useState<BenchmarkReport | null>(null);

  // Live Ollama state
  const [ollamaUrl, setOllamaUrl] = useState(DEFAULT_OLLAMA_URL);
  const [modelName, setModelName] = useState(SUGGESTED_OLLAMA_MODELS[0]);
  const [connStatus, setConnStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [connResult, setConnResult] = useState<OllamaConnectionResult | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>(() => [
    'task_01',
    'task_04',
    'task_05',
    'unseen_01',
    'unseen_04',
  ]);
  const [liveRunning, setLiveRunning] = useState(false);
  const [liveProgress, setLiveProgress] = useState<LiveBenchmarkProgress | null>(null);
  const [liveSummary, setLiveSummary] = useState<LiveBenchmarkSummary | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleRunCompiler = () => {
    const nextReport = runCompilerBenchmark(maxTools, TOOL_REGISTRY, BENCHMARK_TASKS, liveSummary);
    setReport(nextReport);
  };

  const handleTestOllama = async () => {
    setConnStatus('testing');
    const res = await testOllamaConnection(ollamaUrl);
    setConnResult(res);
    setConnStatus(res.ok ? 'ok' : 'error');
    if (res.ok && res.models.length > 0 && !res.models.includes(modelName)) {
      setModelName(res.models[0]);
    }
  };

  const handleToggleTask = (taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId],
    );
  };

  const handleRunLiveOllama = async () => {
    const tasksToRun = BENCHMARK_TASKS.filter((t) => selectedTaskIds.includes(t.id));
    if (tasksToRun.length === 0) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setLiveRunning(true);
    setLiveProgress({
      completedSteps: 0,
      totalSteps: tasksToRun.length * 2,
      currentTaskId: tasksToRun[0].id,
      currentMode: 'raw',
    });

    try {
      const summary = await runLiveOllamaBenchmark({
        baseUrl: ollamaUrl,
        model: modelName.trim() || SUGGESTED_OLLAMA_MODELS[0],
        tasks: tasksToRun,
        maxTools,
        registry: TOOL_REGISTRY,
        onProgress: setLiveProgress,
        signal: controller.signal,
      });
      // A stopped run with zero completed tasks is not a measured result.
      if (summary.taskCount > 0) {
        setLiveSummary(summary);
        setReport(runCompilerBenchmark(maxTools, TOOL_REGISTRY, BENCHMARK_TASKS, summary));
      }
    } finally {
      abortRef.current = null;
      setLiveRunning(false);
      setLiveProgress(null);
    }
  };

  const handleCancelLive = () => {
    abortRef.current?.abort();
  };

  const handleExportJson = () => {
    const activeReport = report ?? runCompilerBenchmark(maxTools, TOOL_REGISTRY, BENCHMARK_TASKS, liveSummary);
    const blob = new Blob([JSON.stringify(activeReport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hyperion-benchmark-k${maxTools}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const visibleRows = useMemo(() => {
    if (!report) return [];
    if (suiteFilter === 'all') return report.tasks;
    return report.tasks.filter((r) => r.task.suite === suiteFilter);
  }, [report, suiteFilter]);

  const modelSuggestions = useMemo(() => {
    const merged = new Set<string>([...(connResult?.models ?? []), ...SUGGESTED_OLLAMA_MODELS]);
    return Array.from(merged);
  }, [connResult]);

  const liveByTaskId = useMemo(() => {
    return new Map((liveSummary?.tasks ?? []).map((t) => [t.taskId, t]));
  }, [liveSummary]);

  // "Measured" only when the live run actually produced at least one real value.
  const liveHasMetrics = useMemo(() => {
    if (!liveSummary) return false;
    return [liveSummary.raw, liveSummary.compiled].some(
      (mode) =>
        mode.avg_latency_ms !== null ||
        mode.avg_prompt_eval_count !== null ||
        mode.valid_json_rate_pct !== null ||
        mode.tool_hit_rate_pct !== null ||
        mode.pass_rate_pct !== null,
    );
  }, [liveSummary]);

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-5 py-8 sm:py-10">
      {/* Header */}
      <div className="flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
            Compiler Benchmark <span className="text-dim">({BENCHMARK_TASKS.length} Tasks)</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            10 core tasks + 5 unseen paraphrased tasks across all 40 MCP schemas. Token math compares minified raw JSON vs. minified compiled schema (+ hint + 1 example) apples-to-apples.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 text-xs text-muted">
            <label htmlFor="bench-topk">Top-K</label>
            <select
              id="bench-topk"
              value={maxTools}
              onChange={(e) => {
                setMaxTools(Number(e.target.value));
                setReport(null);
              }}
              className="h-9 rounded-md border border-line bg-surface px-2.5 font-mono text-xs text-ink transition-colors focus:border-line-strong focus:outline-none"
            >
              {[1, 2, 3, 4, 5].map((k) => (
                <option key={k} value={k}>
                  K = {k}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleRunCompiler}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-ink px-4 text-xs font-semibold text-canvas transition-colors hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run Compiler Benchmark
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            disabled={!report}
            className={`inline-flex h-9 items-center gap-2 rounded-md border px-3.5 text-xs font-medium transition-colors ${
              report
                ? 'border-line bg-transparent text-ink hover:border-line-strong hover:bg-raised'
                : 'cursor-not-allowed border-line bg-transparent text-dim opacity-60'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-x-8 gap-y-8 border-b border-line pb-8 lg:grid-cols-4">
        <div className="min-w-0">
          <div className="text-[11px] font-medium uppercase tracking-wider text-dim">Token Reduction</div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono font-medium tabular-nums text-ink">
            {report ? (
              <>
                <span className="text-lg text-muted">{formatTokens(report.totals.totalRegistryRawTokens)}</span>
                <span className="text-dim">→</span>
                <span className="text-2xl text-ink">{formatTokens(report.totals.totalCompiledTokens)}</span>
                <span className="text-xs font-normal text-dim">~tok</span>
              </>
            ) : (
              <span className="text-2xl text-ink">—</span>
            )}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            {report ? (
              <span className="font-mono text-sm font-medium tabular-nums text-accent">
                {formatPct(report.totals.avgReductionVsRegistryPct)} saved
              </span>
            ) : (
              <span className="text-xs text-dim">Run benchmark to compute</span>
            )}
          </div>
          <div className="mt-1 text-xs text-dim">
            {report
              ? `Minified vs. minified · ${formatPct(report.totals.avgReductionVsSelectedPct)} per-schema`
              : 'Minified raw JSON vs. compiled'}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-dim">Core Suite</span>
            <span className="font-mono text-[10px] text-dim">10 tasks</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-medium tabular-nums text-ink">
            {report ? `${report.totals.coreSuite.hitCount}/${report.totals.coreSuite.taskCount}` : '—'}
            {report && (
              <span className="ml-2 text-sm font-normal text-muted">
                {formatPct(report.totals.coreSuite.hitRatePct)}
              </span>
            )}
          </div>
          <div className="mt-1.5 text-xs text-dim">
            {report ? 'Router hit rate · no hardcoded boosts' : 'General BM25 + synonym groups'}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-dim">Unseen Paraphrased</span>
            <span className="font-mono text-[10px] text-dim">5 tasks</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-medium tabular-nums text-ink">
            {report ? `${report.totals.unseenSuite.hitCount}/${report.totals.unseenSuite.taskCount}` : '—'}
            {report && (
              <span className="ml-2 text-sm font-normal text-muted">
                {formatPct(report.totals.unseenSuite.hitRatePct)}
              </span>
            )}
          </div>
          <div className="mt-1.5 text-xs text-dim">
            {report ? 'Honest generalization stress test' : 'Avoids tool names & keywords'}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-dim">Live Model Pass Rate</span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                liveHasMetrics ? 'text-accent' : 'text-amber-300/90'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${liveHasMetrics ? 'bg-accent' : 'bg-amber-400/80'}`}
              />
              {liveHasMetrics ? 'Measured' : 'Pending'}
            </span>
          </div>
          <div className={`mt-2 font-mono text-2xl font-medium tabular-nums ${liveHasMetrics ? 'text-accent' : 'text-ink'}`}>
            {liveSummary && liveSummary.compiled.pass_rate_pct !== null
              ? formatPct(liveSummary.compiled.pass_rate_pct)
              : 'Pending Run'}
          </div>
          <div className="mt-1.5 text-xs text-dim">
            {liveSummary && liveSummary.raw.pass_rate_pct !== null
              ? `Raw: ${formatPct(liveSummary.raw.pass_rate_pct)} · ${liveSummary.compiled.avg_latency_ms ?? 'null'} ms avg`
              : 'live_pass_rate: null · live_latency_ms: null'}
          </div>
        </div>
      </div>

      {/* Live Ollama Benchmark Panel */}
      <section aria-labelledby="ollama-panel-heading" className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 id="ollama-panel-heading" className="text-[15px] font-semibold text-ink">
              Live Local Ollama Benchmark <span className="font-normal text-dim">(Optional)</span>
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              Compare Raw (all 40 minified schemas) vs. Hyperion (Top-{maxTools} compiled schemas + hints) directly against your local Ollama instance.
            </p>
          </div>
          <span className="shrink-0 font-mono text-[11px] text-dim">
            Zero backend · direct fetch
          </span>
        </div>

        {/* Local Ollama setup command */}
        <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="text-[11px] text-dim">
              1. Start Ollama with browser CORS enabled (run once in your terminal)
            </div>
            <code className="mt-1 block overflow-x-auto whitespace-nowrap font-mono text-xs text-zinc-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              OLLAMA_ORIGINS="*" ollama serve
            </code>
          </div>
          <CopyButton
            value={'OLLAMA_ORIGINS="*" ollama serve'}
            ariaLabel="Copy Ollama serve command"
            label="Copy command"
            className="self-start sm:self-center"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label htmlFor="ollama-url-input" className="block text-xs font-medium text-muted">
              Ollama Base URL
            </label>
            <input
              id="ollama-url-input"
              type="text"
              value={ollamaUrl}
              onChange={(e) => setOllamaUrl(e.target.value)}
              placeholder="http://localhost:11434"
              className="mt-1.5 h-9 w-full rounded-md border border-line bg-surface px-3 font-mono text-xs text-ink placeholder-dim transition-colors focus:border-line-strong focus:outline-none"
            />
          </div>

          <div className="lg:col-span-4">
            <label htmlFor="ollama-model-input" className="block text-xs font-medium text-muted">
              Model Name
            </label>
            <input
              id="ollama-model-input"
              type="text"
              list="ollama-model-suggestions"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              placeholder="llama3.2:3b"
              className="mt-1.5 h-9 w-full rounded-md border border-line bg-surface px-3 font-mono text-xs text-ink placeholder-dim transition-colors focus:border-line-strong focus:outline-none"
            />
            <datalist id="ollama-model-suggestions">
              {modelSuggestions.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-wrap items-end gap-2 lg:col-span-3">
            <button
              type="button"
              onClick={handleTestOllama}
              disabled={connStatus === 'testing' || liveRunning}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-line bg-transparent px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-raised disabled:opacity-50"
            >
              <Wifi className="h-3.5 w-3.5 text-muted" />
              {connStatus === 'testing' ? 'Testing...' : 'Test Ollama Connection'}
            </button>
          </div>
        </div>

        {/* Connection status feedback */}
        {connStatus === 'ok' && connResult && (
          <div className="rounded-md border border-accent/25 bg-accent/[0.05] px-3 py-2 text-xs text-zinc-200">
            Connected to <span className="font-mono">{connResult.baseUrl}</span>
            <span aria-hidden="true" className="mx-2 text-zinc-600">·</span>
            {connResult.models.length > 0 ? (
              <span>Installed models: <span className="font-mono">{connResult.models.join(', ')}</span></span>
            ) : (
              <span>No models listed yet — pull one with <span className="font-mono">ollama pull llama3.2:3b</span>.</span>
            )}
          </div>
        )}

        {connStatus === 'error' && connResult && (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/[0.05] px-3 py-2 text-xs text-amber-100/90">
            {connResult.error}{' '}
            <span className="font-mono text-amber-300">{connResult.hint}</span>
          </div>
        )}

        {/* Task selection & run trigger */}
        <div className="flex flex-col gap-4 border-t border-line pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted">
              Tasks selected for live run: <span className="font-mono tabular-nums text-ink">{selectedTaskIds.length}/{BENCHMARK_TASKS.length}</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedTaskIds(BENCHMARK_TASKS.filter((t) => t.suite === 'core').map((t) => t.id))}
                className="text-xs text-muted hover:text-ink"
              >
                Core 10
              </button>
              <span aria-hidden="true" className="text-zinc-700">·</span>
              <button
                type="button"
                onClick={() => setSelectedTaskIds(BENCHMARK_TASKS.filter((t) => t.suite === 'unseen').map((t) => t.id))}
                className="text-xs text-muted hover:text-ink"
              >
                Unseen 5
              </button>
              <span aria-hidden="true" className="text-zinc-700">·</span>
              <button
                type="button"
                onClick={() => setSelectedTaskIds(BENCHMARK_TASKS.map((t) => t.id))}
                className="text-xs text-muted hover:text-ink"
              >
                All 15
              </button>
              <span aria-hidden="true" className="text-zinc-700">·</span>
              <button
                type="button"
                onClick={() => setSelectedTaskIds([])}
                className="text-xs text-muted hover:text-ink"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {BENCHMARK_TASKS.map((t) => {
              const checked = selectedTaskIds.includes(t.id);
              return (
                <label
                  key={t.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                    checked
                      ? 'border-line-strong bg-raised text-ink'
                      : 'border-line bg-transparent text-muted hover:border-line-strong'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleTask(t.id)}
                    className="h-3.5 w-3.5 accent-emerald-400"
                  />
                  <span className="truncate font-mono text-[11px]">{t.id}</span>
                  <span aria-hidden="true" className="text-zinc-700">·</span>
                  <span className="truncate">{t.category}</span>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="min-w-0 text-xs text-muted">
              {liveRunning && liveProgress ? (
                <span className="font-mono text-ink">
                  Running step {liveProgress.completedSteps + 1}/{liveProgress.totalSteps} · {liveProgress.currentTaskId} ({liveProgress.currentMode})
                </span>
              ) : liveSummary && liveHasMetrics ? (
                <span>
                  Last live run: <span className="font-mono text-ink">{liveSummary.model}</span> · Raw {liveSummary.raw.avg_prompt_eval_count ?? 'null'} eval tokens vs Compiled {liveSummary.compiled.avg_prompt_eval_count ?? 'null'} eval tokens
                </span>
              ) : liveSummary ? (
                <span>
                  Last live run returned no measurements. Check the Ollama URL, model name, and CORS setting.
                </span>
              ) : (
                <span>Runs each selected task twice: Raw (40 minified schemas) vs. Hyperion (Top-{maxTools} compiled).</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {liveRunning ? (
                <button
                  type="button"
                  onClick={handleCancelLive}
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/20"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop Run
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRunLiveOllama}
                  disabled={selectedTaskIds.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-raised px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Run Live Benchmark (Ollama)
                </button>
              )}
            </div>
          </div>

          {liveSummary && (
            <div className="grid grid-cols-1 gap-6 border-t border-line pt-5 sm:grid-cols-2">
              <div className="text-xs">
                <div className="text-[11px] font-medium uppercase tracking-wider text-dim">Raw (All 40 Schemas)</div>
                <div className="mt-2 grid grid-cols-2 gap-2 font-mono tabular-nums text-muted">
                  <span>Latency: <span className="text-ink">{liveSummary.raw.avg_latency_ms ?? 'null'} ms</span></span>
                  <span>Eval tokens: <span className="text-ink">{liveSummary.raw.avg_prompt_eval_count ?? 'null'}</span></span>
                  <span>Valid JSON: <span className="text-ink">{liveSummary.raw.valid_json_rate_pct !== null ? formatPct(liveSummary.raw.valid_json_rate_pct) : 'null'}</span></span>
                  <span>Tool Hit: <span className="text-ink">{liveSummary.raw.tool_hit_rate_pct !== null ? formatPct(liveSummary.raw.tool_hit_rate_pct) : 'null'}</span></span>
                </div>
              </div>
              <div className="text-xs">
                <div className="text-[11px] font-medium uppercase tracking-wider text-dim">Hyperion (Top-{liveSummary.maxTools} Compiled)</div>
                <div className="mt-2 grid grid-cols-2 gap-2 font-mono tabular-nums text-muted">
                  <span>Latency: <span className="text-accent">{liveSummary.compiled.avg_latency_ms ?? 'null'} ms</span></span>
                  <span>Eval tokens: <span className="text-accent">{liveSummary.compiled.avg_prompt_eval_count ?? 'null'}</span></span>
                  <span>Valid JSON: <span className="text-accent">{liveSummary.compiled.valid_json_rate_pct !== null ? formatPct(liveSummary.compiled.valid_json_rate_pct) : 'null'}</span></span>
                  <span>Tool Hit: <span className="text-accent">{liveSummary.compiled.tool_hit_rate_pct !== null ? formatPct(liveSummary.compiled.tool_hit_rate_pct) : 'null'}</span></span>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Suite Filter + Task Table */}
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        {!report ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-medium text-ink">15 benchmark tasks ready (10 core + 5 unseen paraphrased)</p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">
              Use <span className="text-ink">Run Compiler Benchmark</span> above to score every task live through <span className="font-mono">router.ts</span> and <span className="font-mono">schemaCompiler.ts</span> using apples-to-apples minified JSON token counts.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div className="text-xs text-muted">
                Showing {visibleRows.length} of {report.taskCount} tasks · Combined hit rate {report.totals.routerHitCount}/{report.taskCount} ({formatPct(report.totals.routerHitRatePct)})
              </div>
              <div className="flex items-center gap-0.5 rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Filter benchmark suite">
                {([
                  { id: 'all', label: `All (${report.taskCount})` },
                  { id: 'core', label: `Core (${report.totals.coreSuite.taskCount})` },
                  { id: 'unseen', label: `Unseen (${report.totals.unseenSuite.taskCount})` },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSuiteFilter(tab.id)}
                    className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      suiteFilter === tab.id ? 'bg-raised text-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="code-scroll max-w-full overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-[11px] font-medium uppercase tracking-wider text-dim">
                    <th className="px-4 py-3 font-medium">Task</th>
                    <th className="px-4 py-3 font-medium">Selected Tools (Top-{report.maxTools})</th>
                    <th className="px-4 py-3 font-medium">Router Hit</th>
                    <th className="px-4 py-3 text-right font-medium">Raw min. ~tok</th>
                    <th className="px-4 py-3 text-right font-medium">Compiled ~tok</th>
                    <th className="px-4 py-3 text-right font-medium">Reduction</th>
                    {liveSummary && <th className="px-4 py-3 text-right font-medium">Live (ms)</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleRows.map((row) => {
                    const liveRow = liveByTaskId.get(row.task.id);
                    return (
                      <tr key={row.task.id} className="transition-colors hover:bg-raised">
                        <td className="px-4 py-3">
                          <div className="text-xs font-medium text-ink">{row.task.prompt}</div>
                          <div className="mt-0.5 text-[11px] text-dim">
                            <span className={row.task.suite === 'unseen' ? 'text-amber-300/90' : 'text-muted'}>
                              {row.task.suite === 'unseen' ? 'Unseen' : 'Core'}
                            </span>
                            <span aria-hidden="true" className="mx-1.5 text-zinc-700">·</span>
                            <span>{row.task.category}</span>
                            <span aria-hidden="true" className="mx-1.5 text-zinc-700">·</span>
                            <span>Expected: <span className="font-mono text-muted">{row.task.expectedTools.join(' / ')}</span></span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-zinc-300">
                          {row.selectedTools.join(', ')}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium">
                          {row.expectedHit ? (
                            <span className="text-accent">Hit (#{row.hitRank})</span>
                          ) : (
                            <span className="text-rose-300">Miss</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted">
                          {formatTokens(row.registryRawTokens)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-ink">
                          {formatTokens(row.compiledTokens)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-medium tabular-nums text-accent">
                          {formatPct(row.reductionVsRegistryPct)}
                        </td>
                        {liveSummary && (
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted">
                            {liveRow ? (
                              <span>
                                {liveRow.rawMode.latency_ms ?? 'null'} /{' '}
                                <span className="text-accent">{liveRow.compiledMode.latency_ms ?? 'null'}</span>
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {report && (
        <p className="text-xs text-dim">
          Exported JSON reports minified-vs-minified token counts plus <span className="font-mono text-muted">live_latency_ms</span>, <span className="font-mono text-muted">live_prompt_eval_count</span>, and <span className="font-mono text-muted">live_pass_rate</span> (kept <span className="font-mono text-muted">null</span> until a live local Ollama run completes).
        </p>
      )}
    </div>
  );
}
