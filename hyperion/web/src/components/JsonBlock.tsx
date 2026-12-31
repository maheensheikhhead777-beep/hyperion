import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface JsonBlockProps {
  title: string;
  meta?: string;
  content: string;
  maxHeightClass?: string;
  accent?: 'neutral' | 'cyan' | 'emerald' | 'amber' | 'rose';
}

const TITLE_ACCENT: Record<NonNullable<JsonBlockProps['accent']>, string> = {
  neutral: 'text-muted',
  cyan: 'text-ink',
  emerald: 'text-accent',
  amber: 'text-amber-300',
  rose: 'text-rose-300',
};

const TOP_BORDER: Record<NonNullable<JsonBlockProps['accent']>, string> = {
  neutral: 'border-t-transparent',
  cyan: 'border-t-line-strong',
  emerald: 'border-t-accent/40',
  amber: 'border-t-amber-400/40',
  rose: 'border-t-rose-400/40',
};

export function JsonBlock({
  title,
  meta,
  content,
  maxHeightClass = 'max-h-[340px]',
  accent = 'neutral',
}: JsonBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard API can be unavailable in restricted sandboxes; silently ignore.
    }
  };

  return (
    <div className="flex min-w-0 max-w-full flex-col overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className={`truncate font-medium ${TITLE_ACCENT[accent]}`}>{title}</span>
          {meta && (
            <>
              <span aria-hidden="true" className="hidden text-zinc-700 sm:inline">·</span>
              <span className="hidden whitespace-nowrap font-mono tabular-nums text-dim sm:inline">{meta}</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${title}`}
          className={`flex shrink-0 items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
            copied
              ? 'border-accent/30 bg-accent/10 text-accent'
              : 'bg-transparent text-muted hover:border-line-strong hover:bg-raised hover:text-ink'
          }`}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre
        className={`code-scroll overflow-auto bg-[#0c0c0e] p-3.5 font-mono text-xs leading-5 text-zinc-300 whitespace-pre-wrap break-words ${maxHeightClass} border-t ${TOP_BORDER[accent]}`}
      >
        <code>{content}</code>
      </pre>
    </div>
  );
}
