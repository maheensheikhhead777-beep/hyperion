/**
 * Transparent character-based token estimator.
 * Uses Math.ceil(str.length / 4) and is always labeled "~tokens" in the UI
 * so measurements remain grounded and reproducible without a tokenizer binary.
 */
export function estimateTokens(input: string): number {
  if (!input) return 0;
  return Math.ceil(input.length / 4);
}

export function calcReductionPct(rawTokens: number, compiledTokens: number): number {
  if (rawTokens <= 0) return 0;
  const pct = ((rawTokens - compiledTokens) / rawTokens) * 100;
  return Math.round(pct * 10) / 10;
}

export function formatTokens(count: number): string {
  return count.toLocaleString('en-US');
}

export function formatPct(pct: number): string {
  return `${pct.toFixed(1)}%`;
}

export function safeJsonStringify(value: unknown, space = 2): string {
  return JSON.stringify(value, null, space);
}
