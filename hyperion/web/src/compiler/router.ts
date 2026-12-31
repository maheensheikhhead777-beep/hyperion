import type { RouteMatch, RouteResult, RouteScoreBreakdown, ToolSchema } from './types';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'with',
  'by', 'from', 'at', 'is', 'are', 'be', 'this', 'that', 'my', 'me', 'it',
  'before', 'after', 'into', 'about', 'can', 'could', 'please', 'using',
  'our', 'your', 'some', 'any', 'what', 'which', 'how', 'show', 'give',
  'tell', 'out', 'up', 'if', 'whether', 'all', 'also', 'then',
]);

const WEIGHTS = {
  domain: 4.5,
  verb: 4.0,
  noun: 3.8,
  keyword: 3.0,
  name: 3.4,
  param: 2.2,
  desc: 1.0,
};

/**
 * Symmetric, domain-agnostic verb and noun synonym groups.
 * Every term in a group maps to its peer terms during secondary BM25 expansion,
 * avoiding any hardcoded task-specific phrase boosts.
 */
const SYNONYM_GROUPS: string[][] = [
  ['find', 'search', 'grep', 'locate', 'scan', 'lookup', 'discover'],
  ['save', 'write', 'store', 'create', 'persist', 'dump', 'export'],
  ['delete', 'remove', 'rm', 'wipe', 'erase', 'purge', 'clean', 'cleanup'],
  ['edit', 'patch', 'update', 'replace', 'modify', 'change', 'fix', 'swap'],
  ['read', 'open', 'view', 'inspect', 'load', 'cat', 'line', 'lines'],
  ['email', 'mail', 'message', 'notify', 'send', 'smtp', 'inbox', 'unread'],
  ['sql', 'sqlite', 'database', 'db', 'table', 'tables', 'query', 'select', 'rows'],
  ['cpu', 'ram', 'memory', 'vram', 'disk', 'metrics', 'system', 'hardware', 'load'],
  ['shell', 'command', 'bash', 'terminal', 'cli', 'subprocess', 'exec'],
  ['git', 'diff', 'compare', 'changes', 'commit', 'staged', 'branch', 'repo'],
  ['note', 'notes', 'memo', 'markdown', 'vault', 'journal', 'backup'],
  ['web', 'internet', 'online', 'url', 'webpage', 'docs', 'article', 'documentation'],
  ['calendar', 'meeting', 'meetings', 'event', 'events', 'schedule', 'agenda', 'slot'],
  ['process', 'processes', 'pid', 'worker', 'server', 'ollama', 'kill', 'stop', 'terminate'],
  ['summary', 'summarize', 'digest', 'condense', 'report', 'overview'],
  ['temp', 'tmp', 'cache', 'folder', 'directory', 'dir'],
];

const SYNONYM_MAP: Map<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const group of SYNONYM_GROUPS) {
    for (const term of group) {
      const stemmed = stemToken(term);
      const existing = new Set<string>(map.get(term) ?? []);
      for (const peer of group) {
        if (peer !== term) existing.add(peer);
      }
      map.set(term, Array.from(existing));
      if (stemmed !== term) {
        const stemExisting = new Set<string>(map.get(stemmed) ?? []);
        for (const peer of group) {
          if (peer !== stemmed) stemExisting.add(peer);
        }
        map.set(stemmed, Array.from(stemExisting));
      }
    }
  }
  return map;
})();

function stemToken(token: string): string {
  if (token.length > 5 && token.endsWith('ing')) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith('ed')) return token.slice(0, -2);
  if (token.length > 4 && token.endsWith('es')) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

export function tokenizeQuery(query: string): string[] {
  const raw = query
    .toLowerCase()
    .replace(/[_/.-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  return Array.from(new Set(raw));
}

function expandTerms(tokens: string[]): string[] {
  const expanded = new Set<string>();
  for (const token of tokens) {
    expanded.add(token);
    const stem = stemToken(token);
    expanded.add(stem);
    const peers = SYNONYM_MAP.get(token) ?? SYNONYM_MAP.get(stem);
    if (peers) {
      for (const peer of peers) {
        expanded.add(peer);
        expanded.add(stemToken(peer));
      }
    }
  }
  return Array.from(expanded);
}

function splitIdentifier(id: string): string[] {
  return id
    .toLowerCase()
    .replace(/[_.-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function fieldContains(fieldTokens: string[], term: string): boolean {
  const stemmedTerm = stemToken(term);
  return fieldTokens.some((ft) => {
    const sf = stemToken(ft);
    if (ft === term || sf === stemmedTerm) return true;
    // Allow prefix match only for longer technical stems to avoid false hits like "read" in "thread" or "unread"
    return term.length >= 5 && ft.length >= 5 && (ft.startsWith(term) || term.startsWith(ft));
  });
}

function bm25TermFactor(tf: number, df: number, docCount: number): number {
  if (tf <= 0) return 0;
  const k1 = 1.2;
  const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
  const sat = (tf * (k1 + 1)) / (tf + k1);
  return Math.max(0.15, idf * sat);
}

function buildToolBag(tool: ToolSchema) {
  const nameTokens = splitIdentifier(tool.name);
  const verbTokens = tool.tags.verbs.flatMap(splitIdentifier);
  const nounTokens = tool.tags.nouns.flatMap(splitIdentifier);
  const keywordTokens = tool.tags.keywords.flatMap(splitIdentifier);
  const paramTokens = Object.keys(tool.parameters.properties).flatMap(splitIdentifier);
  const descTokens = tokenizeQuery(tool.description);
  const all = new Set([
    tool.tags.domain,
    ...nameTokens,
    ...verbTokens,
    ...nounTokens,
    ...keywordTokens,
    ...paramTokens,
    ...descTokens,
  ]);
  return { nameTokens, verbTokens, nounTokens, keywordTokens, paramTokens, descTokens, all };
}

/**
 * Deterministic, general-purpose BM25-weighted dynamic tool router.
 * Zero hardcoded prompt-phrase boosts: scores every tool purely from weighted
 * field matches and symmetric verb/noun synonym groups.
 */
export function routeTools(
  query: string,
  registry: ToolSchema[],
  maxTools = 3,
): RouteResult {
  const clampedMax = Math.max(1, Math.min(5, Math.floor(maxTools)));
  const queryTokens = tokenizeQuery(query);
  const queryStemSet = new Set(queryTokens.map(stemToken));
  const expanded = expandTerms(queryTokens);

  const bags = registry.map((tool) => ({ tool, bag: buildToolBag(tool) }));
  const docCount = registry.length || 1;

  // Document frequency for each expanded query term
  const dfMap = new Map<string, number>();
  for (const term of expanded) {
    const termStem = stemToken(term);
    let df = 0;
    for (const entry of bags) {
      if (Array.from(entry.bag.all).some((t) => stemToken(t) === termStem || t === term)) {
        df += 1;
      }
    }
    dfMap.set(term, df);
  }

  const ranked: RouteMatch[] = bags.map(({ tool, bag }) => {
    const breakdown: RouteScoreBreakdown = {
      verbMatches: [],
      nounMatches: [],
      domainMatch: false,
      keywordMatches: [],
      paramMatches: [],
      nameMatches: [],
      descMatches: [],
    };

    const matchedSet = new Set<string>();
    let score = 0;

    for (const qToken of queryTokens) {
      const df = dfMap.get(qToken) ?? 1;
      const factor = bm25TermFactor(1, df, docCount);

      if (qToken === tool.tags.domain || stemToken(qToken) === stemToken(tool.tags.domain)) {
        score += WEIGHTS.domain * factor;
        breakdown.domainMatch = true;
        matchedSet.add(qToken);
      }
      if (fieldContains(bag.nameTokens, qToken)) {
        score += WEIGHTS.name * factor;
        breakdown.nameMatches.push(qToken);
        matchedSet.add(qToken);
      }
      if (fieldContains(bag.verbTokens, qToken)) {
        score += WEIGHTS.verb * factor;
        breakdown.verbMatches.push(qToken);
        matchedSet.add(qToken);
      }
      if (fieldContains(bag.nounTokens, qToken)) {
        score += WEIGHTS.noun * factor;
        breakdown.nounMatches.push(qToken);
        matchedSet.add(qToken);
      }
      if (fieldContains(bag.keywordTokens, qToken)) {
        score += WEIGHTS.keyword * factor;
        breakdown.keywordMatches.push(qToken);
        matchedSet.add(qToken);
      }
      if (fieldContains(bag.paramTokens, qToken)) {
        score += WEIGHTS.param * factor;
        breakdown.paramMatches.push(qToken);
        matchedSet.add(qToken);
      }
      if (fieldContains(bag.descTokens, qToken)) {
        score += WEIGHTS.desc * factor;
        breakdown.descMatches.push(qToken);
        matchedSet.add(qToken);
      }
    }

    // Secondary BM25-weighted expansion from symmetric verb/noun synonym groups
    const synonymMatches = new Set<string>();
    for (const term of expanded) {
      if (queryTokens.includes(term) || queryStemSet.has(stemToken(term))) continue;
      const df = dfMap.get(term) ?? 1;
      const synFactor = 0.32 * bm25TermFactor(1, df, docCount);

      let hit = false;
      if (!breakdown.domainMatch && fieldContains([tool.tags.domain], term)) {
        score += WEIGHTS.domain * synFactor * 0.6;
        hit = true;
      }
      if (fieldContains(bag.verbTokens, term)) {
        score += WEIGHTS.verb * synFactor;
        hit = true;
      }
      if (fieldContains(bag.nounTokens, term)) {
        score += WEIGHTS.noun * synFactor;
        hit = true;
      }
      if (fieldContains(bag.nameTokens, term)) {
        score += WEIGHTS.name * synFactor;
        hit = true;
      }
      if (fieldContains(bag.keywordTokens, term)) {
        score += WEIGHTS.keyword * synFactor * 0.6;
        hit = true;
      }
      if (hit && synonymMatches.size < 4) {
        synonymMatches.add(`~${term}`);
      }
    }

    // Surface synonym hits only when there were few direct matches so UI stays crisp
    if (matchedSet.size < 2) {
      for (const sm of synonymMatches) {
        matchedSet.add(sm);
      }
    }

    // Deduplicate breakdown arrays
    breakdown.verbMatches = Array.from(new Set(breakdown.verbMatches));
    breakdown.nounMatches = Array.from(new Set(breakdown.nounMatches));
    breakdown.keywordMatches = Array.from(new Set(breakdown.keywordMatches));
    breakdown.paramMatches = Array.from(new Set(breakdown.paramMatches));
    breakdown.nameMatches = Array.from(new Set(breakdown.nameMatches));
    breakdown.descMatches = Array.from(new Set(breakdown.descMatches));

    return {
      tool,
      score: Math.round(score * 100) / 100,
      normalizedScore: 0,
      matchedTerms: Array.from(matchedSet),
      breakdown,
    };
  });

  // Deterministic tie-breaking by exact name
  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.tool.name.localeCompare(b.tool.name);
  });

  const topScore = ranked[0]?.score ?? 0;
  for (const item of ranked) {
    item.normalizedScore = topScore > 0 ? Math.round((item.score / topScore) * 100) : 0;
  }

  return {
    query,
    maxTools: clampedMax,
    scannedCount: registry.length,
    selected: ranked.slice(0, clampedMax),
    allRanked: ranked,
    queryTokens,
  };
}
