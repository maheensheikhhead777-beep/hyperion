import { ArrowDownToLine } from 'lucide-react';

export type ActiveTab = 'lab' | 'registry' | 'benchmark' | 'overview';

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenDownload: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'lab', label: 'Compiler Lab' },
  { id: 'registry', label: 'Tool Registry' },
  { id: 'benchmark', label: 'Benchmark' },
  { id: 'overview', label: 'Overview' },
];

export function TopNav({ activeTab, onSelectTab, onOpenDownload }: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-xl supports-[backdrop-filter]:bg-canvas/75">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 px-5 sm:gap-8">
        {/* Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('lab')}
          className="flex shrink-0 items-center gap-2.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
        >
          <span
            aria-hidden="true"
            className="grid h-6 w-6 place-items-center rounded-md border border-line bg-raised font-mono text-[11px] font-semibold text-ink"
          >
            H
          </span>
          <span className="whitespace-nowrap text-[13px] font-semibold tracking-[0.18em] text-ink">
            HYPERION
          </span>
        </button>

        {/* Desktop navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 md:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
                  isActive
                    ? 'bg-raised text-ink'
                    : 'text-muted hover:bg-surface hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Primary action */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onOpenDownload}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-ink px-3 py-1.5 text-xs font-semibold text-canvas transition-colors hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>

      {/* Compact mobile tab strip */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center gap-0.5 overflow-x-auto border-t border-line px-3 py-1.5 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-raised text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
