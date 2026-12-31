import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { LAB_PRESETS } from '../compiler/presets';
import { TOOL_REGISTRY } from '../compiler/registry';
import { routeTools } from '../compiler/router';
import { compileToolBundle } from '../compiler/schemaCompiler';
import { formatPct, formatTokens } from '../compiler/tokens';
import type { ConfirmGatePayload, RollbackSnapshot, ToolSchema, ValidationResult } from '../compiler/types';
import { validateToolCall } from '../compiler/validator';
import { JsonBlock } from './JsonBlock';

function buildSampleCallJson(tool: ToolSchema): string {
  return JSON.stringify({ tool: tool.name, args: tool.sampleArgs }, null, 2);
}

function buildMissingFieldJson(tool: ToolSchema): string {
  const argsCopy: Record<string, unknown> = { ...tool.sampleArgs };
  const firstRequired = tool.parameters.required[0];
  if (firstRequired) {
    delete argsCopy[firstRequired];
    return JSON.stringify({ tool: tool.name, args: argsCopy }, null, 2);
  }
  return JSON.stringify({ tool: tool.name }, null, 2);
}

function buildWrongTypeJson(tool: ToolSchema): string {
  const argsCopy: Record<string, unknown> = { ...tool.sampleArgs };
  const firstEntry = Object.entries(tool.parameters.properties)[0];
  if (firstEntry) {
    const [key, propDef] = firstEntry;
    argsCopy[key] = propDef.type === 'string' ? 4209 : propDef.type === 'boolean' ? 'yes' : 'not-a-number';
  }
  return JSON.stringify({ tool: tool.name, args: argsCopy }, null, 2);
}

const PIPELINE_STEPS = [
  { id: '01', label: 'Router', detail: 'BM25 · 40 → K' },
  { id: '02', label: 'Schema Compiler', detail: 'Compact contracts' },
  { id: '03', label: 'Validator & Gate', detail: 'Retry · snapshot · confirm' },
] as const;

function StepBadge({ step }: { step: string }) {
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-line bg-raised font-mono text-[11px] font-medium tabular-nums text-muted">
      {step}
    </span>
  );
}

function StageConnector() {
  return (
    <div aria-hidden="true" className="flex justify-center py-1">
      <div className="flex h-5 w-5 items-center justify-center rounded-full border border-line bg-surface text-dim">
        <ChevronDown className="h-3 w-3" />
      </div>
    </div>
  );
}

export function CompilerLabView() {
  const [prompt, setPrompt] = useState(LAB_PRESETS[0].prompt);
  const [maxTools, setMaxTools] = useState(3);
  const [activeToolName, setActiveToolName] = useState<string>('');
  const [callInput, setCallInput] = useState<string>('');
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [snapshot, setSnapshot] = useState<RollbackSnapshot | null>(null);
  const [confirmGate, setConfirmGate] = useState<ConfirmGatePayload | null>(null);
  const [copiedRetry, setCopiedRetry] = useState(false);
  const [copiedCall, setCopiedCall] = useState(false);

  const routeResult = useMemo(
    () => routeTools(prompt, TOOL_REGISTRY, maxTools),
    [prompt, maxTools],
  );

  const selectedSchemas = useMemo(
    () => routeResult.selected.map((m) => m.tool),
    [routeResult.selected],
  );

  const bundle = useMemo(
    () => compileToolBundle(selectedSchemas, TOOL_REGISTRY),
    [selectedSchemas],
  );

  // Keep active tool synced to a valid item in the current Top-K selection
  useEffect(() => {
    if (selectedSchemas.length === 0) return;
    const stillSelected = selectedSchemas.some((t) => t.name === activeToolName);
    if (!stillSelected) {
      const next = selectedSchemas[0];
      setActiveToolName(next.name);
      setCallInput(buildSampleCallJson(next));
      setValidation(null);
      setSnapshot(null);
      setConfirmGate(null);
    }
  }, [selectedSchemas, activeToolName]);

  const activeTool = useMemo(
    () => selectedSchemas.find((t) => t.name === activeToolName) ?? selectedSchemas[0],
    [selectedSchemas, activeToolName],
  );

  const activeCompiled = useMemo(
    () => bundle.tools.find((t) => t.name === activeTool?.name) ?? bundle.tools[0],
    [bundle.tools, activeTool],
  );

  const handleSelectPreset = (presetPrompt: string) => {
    setPrompt(presetPrompt);
    const nextRoute = routeTools(presetPrompt, TOOL_REGISTRY, maxTools);
    const topTool = nextRoute.selected[0]?.tool;
    if (topTool) {
      setActiveToolName(topTool.name);
      setCallInput(buildSampleCallJson(topTool));
    }
    setValidation(null);
    setSnapshot(null);
    setConfirmGate(null);
  };

  const handleFocusTool = (tool: ToolSchema) => {
    setActiveToolName(tool.name);
    setCallInput(buildSampleCallJson(tool));
    setValidation(null);
    setSnapshot(null);
    setConfirmGate(null);
  };

  const handleRunValidation = (overridePayload?: string) => {
    const payload = overridePayload ?? callInput;
    const res = validateToolCall(payload, selectedSchemas);
    setValidation(res);
    setSnapshot(res.snapshot ?? null);
    setConfirmGate(res.confirmGate ?? null);
  };

  const handleQuickSample = (kind: 'valid' | 'break_json' | 'missing' | 'wrong_type') => {
    if (!activeTool) return;
    let next = '';
    if (kind === 'valid') {
      next = buildSampleCallJson(activeTool);
    } else if (kind === 'break_json') {
      next = `{\n  "tool": "${activeTool.name}",\n  "args": { "broken": true\n`;
    } else if (kind === 'missing') {
      next = buildMissingFieldJson(activeTool);
    } else {
      next = buildWrongTypeJson(activeTool);
    }
    setCallInput(next);
    handleRunValidation(next);
  };

  const handleCopyRetry = async () => {
    if (!validation?.retryPrompt) return;
    try {
      await navigator.clipboard.writeText(validation.retryPrompt);
      setCopiedRetry(true);
      window.setTimeout(() => setCopiedRetry(false), 1400);
    } catch {
      // Ignore clipboard failure in restricted iframe sandboxes
    }
  };

  const handleCopyCall = async () => {
    try {
      await navigator.clipboard.writeText(callInput);
      setCopiedCall(true);
      window.setTimeout(() => setCopiedCall(false), 1400);
    } catch {
      // Ignore clipboard failure in restricted iframe sandboxes
    }
  };

  const isEmptyQuery = prompt.trim().length === 0;

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-8 sm:py-10">
      {/* Header */}
      <section className="flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-dim">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
            Interactive compiler pipeline
          </p>
          <h1
            className="mt-3 text-[28px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[34px]"
            style={{ textWrap: 'balance' }}
          >
            The model isn&apos;t the bottleneck, the interface is.
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-muted">
            Route 40 MCP schemas down to top-{maxTools} compact contracts, validate raw model JSON, and gate side effects before execution.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
          <span className="whitespace-nowrap font-mono text-[11px] text-dim">
            ~tokens = Math.ceil(minified / 4)
          </span>
          <span aria-hidden="true" className="hidden text-zinc-700 sm:inline">·</span>
          <span className="whitespace-nowrap text-[11px] font-medium text-amber-300/90">
            Simulated local runtime
          </span>
        </div>
      </section>

      {/* Task Prompt & Controls */}
      <section aria-label="Task prompt and routing controls" className="mt-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="min-w-0 lg:col-span-9">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
              <label htmlFor="task-prompt-input" className="text-[13px] font-medium text-ink">
                User task prompt
              </label>
              <span className="text-xs tabular-nums text-dim">
                {routeResult.queryTokens.length} intent tokens extracted
              </span>
            </div>
            <input
              id="task-prompt-input"
              type="text"
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                setValidation(null);
              }}
              placeholder="Describe a local task, e.g. Find TODO comments in src/ and save a summary file"
              className="mt-2 w-full rounded-md border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder-dim transition-colors focus:border-line-strong focus:outline-none focus:ring-2 focus:ring-line-strong/40"
            />
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {LAB_PRESETS.map((preset) => {
                const isActive = prompt === preset.prompt;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.prompt)}
                    className={`truncate rounded-md border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      isActive
                        ? 'border-line-strong bg-raised text-ink'
                        : 'border-line bg-transparent text-muted hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex min-w-0 flex-col justify-between gap-3 border-t border-line pt-5 lg:col-span-3 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <div>
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <label htmlFor="topk-slider" className="font-medium text-ink">
                  Top-K compiled tools
                </label>
                <span className="font-mono text-sm font-medium tabular-nums text-ink">
                  {maxTools} / {TOOL_REGISTRY.length}
                </span>
              </div>
              <input
                id="topk-slider"
                type="range"
                min={1}
                max={5}
                step={1}
                value={maxTools}
                onChange={(e) => setMaxTools(Number(e.target.value))}
                className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-raised accent-emerald-400"
              />
              <div className="mt-1.5 flex justify-between font-mono text-[11px] tabular-nums text-dim">
                <span>1</span>
                <span>2</span>
                <span>3</span>
                <span>4</span>
                <span>5</span>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-muted">
              Smaller K lowers prompt overhead and reduces wrong-tool selection for 3B–8B models.
            </p>
          </div>
        </div>
      </section>

      {/* Pipeline Flow Map */}
      <section aria-label="Compiler pipeline overview" className="mt-8">
        <ol className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
          {PIPELINE_STEPS.map((step, idx) => (
            <li key={step.id} className="contents">
              <div className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-surface px-3.5 py-2.5">
                <StepBadge step={step.id} />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-ink">{step.label}</div>
                  <div className="truncate font-mono text-[11px] text-dim">{step.detail}</div>
                </div>
              </div>
              {idx < PIPELINE_STEPS.length - 1 && (
                <div aria-hidden="true" className="hidden items-center justify-center px-0.5 text-zinc-600 md:flex">
                  <ArrowRight className="h-4 w-4" />
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      {/* Live Token Summary Strip */}
      <section
        aria-label="Live token reduction summary"
        className="mt-8 grid grid-cols-2 gap-x-8 gap-y-6 border-y border-line py-6 lg:grid-cols-4"
      >
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-dim">Full Registry (40 Raw)</div>
          <div className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-ink">
            {formatTokens(bundle.registryRawTokens)} <span className="text-xs font-normal text-dim">~tokens</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-dim">Compiled Top-{maxTools} + Examples</div>
          <div className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-ink">
            {formatTokens(bundle.compiledWithExamplesTokens)} <span className="text-xs font-normal text-dim">~tokens</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-dim">Reduction vs Full Registry</div>
          <div className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-accent">
            {formatPct(bundle.reductionVsRegistryPct)}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-dim">Schema Compression (Selected {maxTools})</div>
          <div className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-accent">
            {formatPct(bundle.reductionVsSelectedRawPct)}
          </div>
        </div>
      </section>

      {/* Stage 1: Tool Router */}
      <section aria-labelledby="stage-1-heading" className="mt-10">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div className="flex min-w-0 items-start gap-3">
            <StepBadge step="01" />
            <div className="min-w-0">
              <h2 id="stage-1-heading" className="text-[15px] font-semibold text-ink">
                Dynamic Tool Router
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Deterministic BM25-weighted match over domain tags, verbs, nouns, keywords, and parameter names.
              </p>
            </div>
          </div>
          <div className="shrink-0 font-mono text-[11px] tabular-nums text-dim">
            {routeResult.scannedCount} scanned · {routeResult.selected.length} selected
          </div>
        </div>

        {isEmptyQuery && (
          <p className="mt-3 rounded-md border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-xs text-amber-300">
            Empty prompt entered — showing alphabetical fallback tools until you type a task or select a preset.
          </p>
        )}

        <div className="mt-2 divide-y divide-line">
          {routeResult.selected.map((match, idx) => {
            const isActive = match.tool.name === activeTool?.name;
            const barWidth = Math.max(8, match.normalizedScore);
            return (
              <button
                key={match.tool.name}
                type="button"
                onClick={() => handleFocusTool(match.tool)}
                aria-pressed={isActive}
                className={`flex w-full flex-col gap-2.5 rounded-md px-3 py-3.5 text-left transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  isActive
                    ? 'bg-surface'
                    : 'hover:bg-surface/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-mono text-[11px] tabular-nums text-dim">
                      #{idx + 1}
                    </span>
                    <span className="font-mono text-[13px] font-medium text-ink">
                      {match.tool.name}
                    </span>
                    <span className="text-xs text-dim">{match.tool.tags.domain}</span>
                    <span
                      className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                        match.tool.safetyClass === 'reversible'
                          ? 'border-accent/25 bg-accent/10 text-accent'
                          : 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {match.tool.safetyClass === 'reversible' ? 'Reversible' : 'Irreversible'}
                    </span>
                  </div>
                  <div className="mt-1.5 truncate text-xs text-muted">
                    {match.matchedTerms.length > 0 ? (
                      <>
                        Matched: <span className="font-mono text-zinc-300">{match.matchedTerms.join(' · ')}</span>
                      </>
                    ) : (
                      <span>No direct keyword match (fallback rank)</span>
                    )}
                  </div>
                </div>

                <div className="flex w-full items-center gap-3 sm:w-56 sm:shrink-0">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-raised">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        isActive ? 'bg-ink' : 'bg-zinc-600'
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <span className="w-12 shrink-0 text-right font-mono text-xs tabular-nums text-muted">
                    {match.score.toFixed(1)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <StageConnector />

      {/* Stage 2: Schema Compiler */}
      <section aria-labelledby="stage-2-heading" className="mt-6">
        <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <StepBadge step="02" />
            <div className="min-w-0">
              <h2 id="stage-2-heading" className="text-[15px] font-semibold text-ink">
                Schema Compiler
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Minified raw JSON vs. minified compiled schema (with ≤8-word hint + 1 example). Viewer shows formatted raw JSON for readability.
              </p>
            </div>
          </div>
          <div className="code-scroll flex max-w-full shrink-0 flex-wrap items-center gap-0.5 self-start rounded-md border border-line bg-surface p-0.5">
            {bundle.tools.map((ct) => {
              const isSelected = ct.name === activeCompiled?.name;
              return (
                <button
                  key={ct.name}
                  type="button"
                  onClick={() => {
                    const schema = selectedSchemas.find((s) => s.name === ct.name);
                    if (schema) handleFocusTool(schema);
                  }}
                  className={`whitespace-nowrap rounded px-2.5 py-1 font-mono text-xs transition-colors ${
                    isSelected
                      ? 'bg-raised text-ink'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {ct.name}
                </button>
              );
            })}
          </div>
        </div>

        {activeCompiled && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
              <span>
                Tool: <span className="font-mono text-ink">{activeCompiled.name}</span>
              </span>
              <span aria-hidden="true" className="hidden text-zinc-700 sm:inline">·</span>
              <span>
                Raw (minified): <span className="font-mono tabular-nums text-ink">{formatTokens(activeCompiled.rawTokens)} ~tokens</span>
              </span>
              <span aria-hidden="true" className="hidden text-zinc-700 sm:inline">·</span>
              <span>
                Compiled + Hint + Example: <span className="font-mono tabular-nums text-ink">{formatTokens(activeCompiled.compiledTotalTokens)} ~tokens</span>
              </span>
              <span aria-hidden="true" className="hidden text-zinc-700 sm:inline">·</span>
              <span>
                Saved: <span className="font-mono tabular-nums text-accent">{formatTokens(activeCompiled.savedTokens)} ~tokens ({formatPct(activeCompiled.reductionPct)})</span>
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <JsonBlock
                title="Raw MCP JSON Schema (formatted view)"
                meta={`${formatTokens(activeCompiled.rawTokens)} ~tokens minified`}
                content={activeCompiled.rawJson}
                maxHeightClass="max-h-[360px]"
              />
              <div className="flex min-w-0 flex-col gap-4">
                <JsonBlock
                  title="Compiled Compact Schema + Hint (minified)"
                  meta={`${formatTokens(activeCompiled.compiledTokens)} ~tokens`}
                  content={activeCompiled.compiledJson}
                  maxHeightClass="max-h-[160px]"
                  accent="cyan"
                />
                <JsonBlock
                  title="1 Concrete JSON Call Example"
                  meta={`${formatTokens(activeCompiled.exampleTokens)} ~tokens`}
                  content={JSON.stringify(activeCompiled.exampleCall, null, 2)}
                  maxHeightClass="max-h-[160px]"
                  accent="emerald"
                />
              </div>
            </div>
          </>
        )}
      </section>

      <StageConnector />

      {/* Stage 3: Validator & Rollback Sandbox */}
      <section aria-labelledby="stage-3-heading" className="mt-6">
        <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <StepBadge step="03" />
            <div className="min-w-0">
              <h2 id="stage-3-heading" className="text-[15px] font-semibold text-ink">
                Validator, Safety Gate &amp; Rollback Sandbox
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Paste or edit simulated 3B–8B model JSON output. Invalid calls return concise retry instructions; valid calls route to snapshot or confirmation.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <ShieldCheck className="h-3 w-3 text-accent" />
              Reversible Snapshot
            </span>
            <span aria-hidden="true" className="text-zinc-700">·</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300/90">
              <ShieldAlert className="h-3 w-3" />
              Irreversible Confirm Gate
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
          {/* Left: Editable tool call JSON */}
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-dim">Presets</span>
              <button
                type="button"
                onClick={() => handleQuickSample('valid')}
                className="rounded-md border border-accent/30 bg-accent/[0.06] px-2.5 py-1.5 text-xs font-medium text-accent transition-colors hover:border-accent/50 hover:bg-accent/10"
              >
                Valid Call
              </button>
              <button
                type="button"
                onClick={() => handleQuickSample('break_json')}
                className="rounded-md border border-line bg-transparent px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-rose-500/40 hover:text-rose-200"
              >
                Break JSON
              </button>
              <button
                type="button"
                onClick={() => handleQuickSample('missing')}
                className="rounded-md border border-line bg-transparent px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-rose-500/40 hover:text-rose-200"
              >
                Missing Field
              </button>
              <button
                type="button"
                onClick={() => handleQuickSample('wrong_type')}
                className="rounded-md border border-line bg-transparent px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-rose-500/40 hover:text-rose-200"
              >
                Wrong Type
              </button>
            </div>

            <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface focus-within:border-line-strong focus-within:ring-2 focus-within:ring-line-strong/30">
              <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5">
                <label htmlFor="validator-json-input" className="font-mono text-[11px] text-dim">
                  simulated-model-output.json
                </label>
                <button
                  type="button"
                  onClick={handleCopyCall}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted transition-colors hover:bg-raised hover:text-ink"
                >
                  {copiedCall ? <Check className="h-3 w-3 text-accent" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedCall ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <textarea
                id="validator-json-input"
                value={callInput}
                onChange={(e) => setCallInput(e.target.value)}
                rows={10}
                spellCheck={false}
                className="code-scroll w-full resize-y bg-[#0c0c0e] p-3.5 font-mono text-xs leading-5 text-zinc-200 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted">
                Active set: {selectedSchemas.length} compiled tools (accepts raw or markdown-fenced JSON)
              </span>
              <button
                type="button"
                onClick={() => handleRunValidation()}
                className="inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-xs font-semibold text-canvas transition-colors hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Validate Call
              </button>
            </div>
          </div>

          {/* Right: Outcome panel */}
          <div className="flex min-w-0 flex-col">
            {!validation && (
              <div className="flex min-h-[280px] flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-line bg-surface/50 p-6 text-center">
                <div className="grid h-9 w-9 place-items-center rounded-full border border-line bg-raised text-dim">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <p className="mt-3 text-sm font-medium text-ink">Ready to validate tool call</p>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted">
                  Click <span className="text-ink">Validate Call</span> or test a failure preset to inspect the structured retry prompt, reversible snapshot diff, or irreversible confirmation gate.
                </p>
              </div>
            )}

            {validation && validation.mode === 'error' && (
              <div className="flex min-w-0 flex-1 flex-col gap-3 rounded-lg border border-rose-500/25 bg-rose-500/[0.04] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Validation failed ({validation.issues.length} {validation.issues.length === 1 ? 'issue' : 'issues'})</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyRetry}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      copiedRetry
                        ? 'border-accent/40 bg-accent/10 text-accent'
                        : 'border-rose-500/30 bg-transparent text-rose-200 hover:bg-rose-500/10'
                    }`}
                  >
                    {copiedRetry ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedRetry ? 'Copied' : 'Copy Retry Prompt'}</span>
                  </button>
                </div>
                <p className="text-xs text-rose-200/70">
                  Concise small-model retry message (no raw stack trace):
                </p>
                <pre className="code-scroll max-h-[300px] overflow-auto rounded-md border border-rose-500/20 bg-[#0d0a0b] p-3 font-mono text-xs leading-5 text-rose-100 whitespace-pre-wrap break-words">
                  {validation.retryPrompt}
                </pre>
              </div>
            )}

            {validation && validation.mode === 'reversible_snapshot' && snapshot && (
              <div className="flex min-w-0 flex-1 flex-col gap-3 rounded-lg border border-accent/25 bg-accent/[0.04] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-accent">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>
                        {snapshot.status === 'applied' ? 'Reversible Snapshot Created' : 'Snapshot Rolled Back'}
                      </span>
                      <span className="rounded-full border border-accent/25 bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                        Reversible
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">
                      <span className="font-mono text-zinc-200">{snapshot.targetPath}</span>
                      <span aria-hidden="true" className="mx-2 text-zinc-700">·</span>
                      <span>{snapshot.summary}</span>
                      <span aria-hidden="true" className="mx-2 text-zinc-700">·</span>
                      <span>Simulated</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSnapshot((prev) =>
                        prev
                          ? { ...prev, status: prev.status === 'applied' ? 'rolled_back' : 'applied' }
                          : null,
                      )
                    }
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      snapshot.status === 'applied'
                        ? 'border-accent/40 bg-accent/10 text-accent hover:bg-accent/20'
                        : 'border-line bg-raised text-ink hover:border-line-strong'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{snapshot.status === 'applied' ? 'Rollback Snapshot' : 'Re-apply Snapshot'}</span>
                  </button>
                </div>

                {snapshot.status === 'rolled_back' && (
                  <div className="rounded-md border border-line bg-surface px-3 py-2 text-xs text-zinc-300">
                    State restored to pre-edit baseline. No changes remain on <span className="font-mono [overflow-wrap:anywhere]">{snapshot.targetPath}</span>.
                  </div>
                )}

                <div className="code-scroll max-h-[240px] overflow-auto rounded-md border border-line bg-[#0c0c0e] font-mono text-xs leading-5">
                  {snapshot.diff.map((line, i) => {
                    const isAdded = line.type === 'added';
                    const isRemoved = line.type === 'removed';
                    return (
                      <div
                        key={i}
                        className={`flex gap-3 px-3 py-0.5 ${
                          snapshot.status === 'rolled_back'
                            ? isRemoved
                              ? 'bg-accent/10 text-accent'
                              : isAdded
                                ? 'bg-raised text-dim line-through'
                                : 'text-muted'
                            : isAdded
                              ? 'bg-accent/10 text-accent'
                              : isRemoved
                                ? 'bg-rose-500/10 text-rose-300'
                                : 'text-muted'
                        }`}
                      >
                        <span className="w-4 shrink-0 select-none text-right opacity-70">
                          {isAdded ? '+' : isRemoved ? '-' : ' '}
                        </span>
                        <span className="min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{line.text}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {validation && validation.mode === 'irreversible_gate' && confirmGate && (
              <div className="flex min-w-0 flex-1 flex-col gap-3 rounded-lg border border-amber-500/25 bg-amber-500/[0.04] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-amber-300">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span>
                        {confirmGate.status === 'pending'
                          ? 'Dry-Run / Confirm Gate'
                          : confirmGate.status === 'approved'
                            ? 'Approved (Simulated Dispatch)'
                            : 'Execution Cancelled'}
                      </span>
                      <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                        Irreversible
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-amber-100/70">{confirmGate.reason}</p>
                  </div>
                </div>

                <div className="rounded-md border border-amber-500/20 bg-[#0f0d0a] px-3 py-2 text-xs text-zinc-200">
                  <span className="text-amber-300/90">Action:</span> {confirmGate.summary}
                </div>

                <pre className="code-scroll max-h-[180px] overflow-auto rounded-md border border-amber-500/15 bg-[#0d0b08] p-3 font-mono text-xs leading-5 text-zinc-300 whitespace-pre-wrap break-words">
                  {JSON.stringify({ tool: confirmGate.toolName, args: confirmGate.args }, null, 2)}
                </pre>

                <div className="mt-auto flex flex-wrap items-center justify-end gap-2 pt-1">
                  {confirmGate.status === 'pending' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmGate((prev) => (prev ? { ...prev, status: 'cancelled' } : null))}
                        className="rounded-md border border-line bg-raised px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-line-strong"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmGate((prev) => (prev ? { ...prev, status: 'approved' } : null))}
                        className="rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-[#171206] transition-colors hover:bg-amber-300"
                      >
                        Approve Execution
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmGate((prev) => (prev ? { ...prev, status: 'pending' } : null))}
                      className="rounded-md border border-line bg-raised px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-line-strong"
                    >
                      Reset Gate
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
