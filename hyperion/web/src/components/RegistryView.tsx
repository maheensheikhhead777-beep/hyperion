import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { TOOL_DOMAINS, TOOL_REGISTRY } from '../compiler/registry';
import { compileToolSchema } from '../compiler/schemaCompiler';
import { formatPct, formatTokens } from '../compiler/tokens';
import type { SafetyClass, ToolDomain, ToolSchema } from '../compiler/types';
import { SchemaDiffModal } from './SchemaDiffModal';

export function RegistryView() {
  const [search, setSearch] = useState('');
  const [domainFilter, setDomainFilter] = useState<'all' | ToolDomain>('all');
  const [safetyFilter, setSafetyFilter] = useState<'all' | SafetyClass>('all');
  const [selectedTool, setSelectedTool] = useState<ToolSchema | null>(null);

  const enriched = useMemo(
    () =>
      TOOL_REGISTRY.map((tool) => ({
        tool,
        compiled: compileToolSchema(tool),
      })),
    [],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ tool }) => {
      if (domainFilter !== 'all' && tool.tags.domain !== domainFilter) return false;
      if (safetyFilter !== 'all' && tool.safetyClass !== safetyFilter) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.tags.domain.toLowerCase().includes(q) ||
        tool.tags.verbs.some((v) => v.includes(q)) ||
        tool.tags.nouns.some((n) => n.includes(q))
      );
    });
  }, [enriched, search, domainFilter, safetyFilter]);

  const totals = useMemo(() => {
    const raw = filtered.reduce((s, r) => s + r.compiled.rawTokens, 0);
    const comp = filtered.reduce((s, r) => s + r.compiled.compiledTotalTokens, 0);
    const pct = raw > 0 ? ((raw - comp) / raw) * 100 : 0;
    return { raw, comp, pct };
  }, [filtered]);

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-5 py-8 sm:py-10">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
            MCP Tool Registry <span className="text-dim">({TOOL_REGISTRY.length})</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            40 realistic MCP schemas across 10 domains. Token counts compare minified raw vs. minified compiled (+ hint + example).
          </p>
        </div>

        {/* Metric badges: own right-aligned row, never wrapped beside the subtitle */}
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
          <span className="inline-flex items-center rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[11px] tabular-nums text-muted">
            Showing {filtered.length} tools
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[11px] tabular-nums text-muted">
            <span>{formatTokens(totals.raw)}</span>
            <span aria-hidden="true" className="text-dim">→</span>
            <span className="text-ink">{formatTokens(totals.comp)}</span>
            <span className="text-dim">~tokens</span>
            <span className="ml-0.5 rounded border border-accent/25 bg-accent/10 px-1 py-px text-[10px] font-medium text-accent">
              −{formatPct(totals.pct)}
            </span>
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative min-w-0 flex-1 lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dim" />
          <label htmlFor="registry-search" className="sr-only">
            Search tool registry
          </label>
          <input
            id="registry-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, domain, verb, or keyword..."
            className="h-9 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder-dim transition-colors focus:border-line-strong focus:outline-none focus:ring-2 focus:ring-line-strong/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="domain-select" className="text-xs text-muted">
              Domain
            </label>
            <select
              id="domain-select"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'all' | ToolDomain)}
              className="h-9 rounded-md border border-line bg-surface px-2.5 text-xs text-ink transition-colors focus:border-line-strong focus:outline-none"
            >
              <option value="all">All domains (10)</option>
              {TOOL_DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-0.5 rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Filter by safety class">
            {(['all', 'reversible', 'irreversible'] as const).map((option) => {
              const isActive = safetyFilter === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSafetyFilter(option)}
                  className={`whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                    isActive
                      ? 'bg-raised text-ink'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <p className="text-sm font-medium text-ink">No matching tools found</p>
            <p className="mt-1 text-xs text-muted">
              Clear your search text or switch domain and safety filters back to all.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDomainFilter('all');
                setSafetyFilter('all');
              }}
              className="mt-4 rounded-md border border-line bg-raised px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-line-strong"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="max-w-full">
            <table className="w-full table-fixed border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] font-medium uppercase tracking-wider text-dim">
                  <th className="px-4 py-2.5 font-medium">Tool</th>
                  <th className="hidden w-[116px] px-3 py-2.5 font-medium md:table-cell">Domain</th>
                  <th className="hidden w-[104px] px-3 py-2.5 font-medium sm:table-cell">Safety</th>
                  <th className="w-[176px] px-4 py-2.5 text-right font-medium sm:w-[196px]">
                    <span className="hidden sm:inline">Raw → Compiled</span>
                    <span className="sm:hidden">~tokens</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map(({ tool, compiled }) => (
                  <tr
                    key={tool.name}
                    onClick={() => setSelectedTool(tool)}
                    className="cursor-pointer transition-colors hover:bg-raised"
                  >
                    <td className="min-w-0 px-4 py-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTool(tool);
                        }}
                        className="block w-full max-w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong rounded-sm"
                      >
                        <div className="truncate font-mono text-xs font-medium text-ink">{tool.name}</div>
                        <div className="mt-0.5 max-w-[240px] truncate text-xs text-muted lg:max-w-md">
                          {tool.description}
                        </div>
                      </button>
                    </td>
                    <td className="hidden truncate px-3 py-2.5 text-xs text-muted md:table-cell">
                      {tool.tags.domain}
                    </td>
                    <td className="hidden px-3 py-2.5 text-xs sm:table-cell">
                      {tool.safetyClass === 'reversible' ? (
                        <span className="inline-flex items-center gap-1.5 text-muted">
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent/80" />
                          Reversible
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-300/90">
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-400/80" />
                          Irreversible
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      <span className="text-muted">{formatTokens(compiled.rawTokens)}</span>
                      <span aria-hidden="true" className="mx-1.5 text-zinc-700">→</span>
                      <span className="text-ink">{formatTokens(compiled.compiledTotalTokens)}</span>
                      <span className="ml-2 inline-block rounded border border-accent/25 bg-accent/10 px-1 py-px text-[10px] font-medium text-accent">
                        −{formatPct(compiled.reductionPct)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SchemaDiffModal tool={selectedTool} onClose={() => setSelectedTool(null)} />
    </div>
  );
}
