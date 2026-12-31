import { useEffect } from 'react';
import { X } from 'lucide-react';
import { compileToolSchema } from '../compiler/schemaCompiler';
import { formatPct, formatTokens } from '../compiler/tokens';
import type { ToolSchema } from '../compiler/types';
import { JsonBlock } from './JsonBlock';

interface SchemaDiffModalProps {
  tool: ToolSchema | null;
  onClose: () => void;
}

export function SchemaDiffModal({ tool, onClose }: SchemaDiffModalProps) {
  useEffect(() => {
    if (!tool) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tool, onClose]);

  if (!tool) return null;

  const compiled = compileToolSchema(tool);
  const formattedExample = JSON.stringify(compiled.exampleCall, null, 2);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schema-diff-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-line-strong bg-surface shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 id="schema-diff-title" className="truncate font-mono text-base font-semibold text-ink">
              {tool.name}
            </h2>
            <p className="mt-1 text-xs text-muted">
              <span>{tool.tags.domain}</span>
              <span aria-hidden="true" className="mx-2 text-zinc-700">·</span>
              <span>{tool.server}</span>
              <span aria-hidden="true" className="mx-2 text-zinc-700">·</span>
              <span className={tool.safetyClass === 'reversible' ? 'text-muted' : 'text-amber-300'}>
                {tool.safetyClass === 'reversible' ? 'Reversible' : 'Irreversible (Confirm Gate)'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schema diff dialog"
            className="rounded-md p-2 text-muted transition-colors hover:bg-raised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary metrics bar */}
        <div className="grid shrink-0 grid-cols-2 gap-4 border-b border-line px-4 py-4 text-xs sm:grid-cols-4 sm:px-5">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-dim">Raw MCP (minified)</div>
            <div className="mt-1 font-mono text-sm font-medium tabular-nums text-ink">
              {formatTokens(compiled.rawTokens)} ~tokens
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-dim">Compiled + Hint + Example</div>
            <div className="mt-1 font-mono text-sm font-medium tabular-nums text-ink">
              {formatTokens(compiled.compiledTotalTokens)} ~tokens
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-dim">Saved (minified delta)</div>
            <div className="mt-1 font-mono text-sm font-medium tabular-nums text-accent">
              {formatTokens(compiled.savedTokens)} ~tokens
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-dim">Reduction</div>
            <div className="mt-1 font-mono text-sm font-medium tabular-nums text-accent">
              {formatPct(compiled.reductionPct)}
            </div>
          </div>
        </div>

        {/* Side-by-side panes */}
        <div className="code-scroll min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#0c0c0e] p-3 sm:p-5 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
          <JsonBlock
            title="Raw MCP JSON Schema (formatted view)"
            meta={`${formatTokens(compiled.rawTokens)} ~tokens minified`}
            content={compiled.rawJson}
            maxHeightClass="max-h-[460px]"
          />
          <div className="flex flex-col gap-4">
            <JsonBlock
              title="Compiled Compact Schema + Hint (minified)"
              meta={`${formatTokens(compiled.compiledTokens)} ~tokens`}
              content={compiled.compiledJson}
              maxHeightClass="max-h-[260px]"
              accent="cyan"
            />
            <JsonBlock
              title="Concrete Micro-Example"
              meta={`${formatTokens(compiled.exampleTokens)} ~tokens`}
              content={formattedExample}
              maxHeightClass="max-h-[160px]"
              accent="emerald"
            />
          </div>
        </div>

        {/* Footer note */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
          <span className="min-w-0 break-words">
            Tags: {tool.tags.verbs.slice(0, 4).join(', ')} · {tool.tags.nouns.slice(0, 4).join(', ')}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-line bg-raised px-3.5 py-1.5 font-medium text-ink transition-colors hover:border-line-strong"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
