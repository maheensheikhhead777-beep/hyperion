import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOL_REGISTRY } from './registry';
import { routeTools } from './router';
import { compileToolBundle, compileToolSchema } from './schemaCompiler';
import { validateToolCall } from './validator';
import { runCompilerBenchmark } from './benchmark';
import { estimateTokens } from './tokens';
import { buildCompiledModePrompt, buildRawModePrompt } from './ollamaClient';

test('registry contains exactly 40 MCP-style tools across 10 domains', () => {
  assert.equal(TOOL_REGISTRY.length, 40);
  const domains = new Set(TOOL_REGISTRY.map((t) => t.tags.domain));
  assert.equal(domains.size, 10);
  const names = new Set(TOOL_REGISTRY.map((t) => t.name));
  assert.equal(names.size, 40);
});

test('token estimator uses transparent Math.ceil(len / 4)', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens('abcd'), 1);
  assert.equal(estimateTokens('abcde'), 2);
});

test('schemaCompiler uses apples-to-apples minified raw vs minified compiled JSON and adds <=8 word hint', () => {
  for (const tool of TOOL_REGISTRY) {
    const compiled = compileToolSchema(tool);
    assert.equal(compiled.rawMinifiedJson, JSON.stringify(compiled.rawObject));
    assert.equal(compiled.rawTokens, estimateTokens(compiled.rawMinifiedJson));
    assert.equal(compiled.compiledTokens, estimateTokens(compiled.compiledJson));
    assert.equal(compiled.exampleTokens, estimateTokens(compiled.exampleJson));
    assert.ok(compiled.hint.length > 0, `${tool.name} missing hint`);
    assert.ok(
      compiled.hint.split(/\s+/).length <= 8,
      `${tool.name} hint exceeds 8 words: "${compiled.hint}"`,
    );
    assert.equal(compiled.compiledObject.hint, compiled.hint);
    assert.ok(
      compiled.compiledTokens < compiled.rawTokens,
      `Expected compiled schema to be smaller than minified raw for ${tool.name} (${compiled.compiledTokens} vs ${compiled.rawTokens})`,
    );
    assert.deepEqual(compiled.compiledObject.required, tool.parameters.required);
  }

  const bundle = compileToolBundle([TOOL_REGISTRY[0]], TOOL_REGISTRY);
  assert.equal(bundle.registryRawTokens, estimateTokens(bundle.registryRawMinifiedJson));
  assert.ok(bundle.reductionVsRegistryPct > 85);
});

test('router uses general BM25 scoring with zero hardcoded boosts across core tasks', () => {
  const todoRoute = routeTools('Find TODO comments in src/ and save a summary file', TOOL_REGISTRY, 3);
  assert.equal(todoRoute.scannedCount, 40);
  assert.equal(todoRoute.selected.length, 3);
  const todoNames = todoRoute.selected.map((m) => m.tool.name);
  assert.ok(todoNames.includes('search_grep'), `Expected search_grep in ${todoNames.join(', ')}`);
  assert.ok(todoNames.includes('fs_write_file'), `Expected fs_write_file in ${todoNames.join(', ')}`);

  assert.equal(routeTools('Delete temp cache folder with shell command', TOOL_REGISTRY, 3).selected[0].tool.name, 'shell_exec');
  assert.equal(routeTools('Check git diff before committing', TOOL_REGISTRY, 3).selected[0].tool.name, 'git_diff');
  assert.equal(routeTools('Send status email to Alex', TOOL_REGISTRY, 3).selected[0].tool.name, 'email_send');
  assert.equal(routeTools('Create a backup note of my config', TOOL_REGISTRY, 3).selected[0].tool.name, 'notes_create');
});

test('validator parses markdown fences, flags errors cleanly, snapshots reversible calls, and gates irreversible calls', () => {
  const writeTool = TOOL_REGISTRY.find((t) => t.name === 'fs_write_file')!;
  const shellTool = TOOL_REGISTRY.find((t) => t.name === 'shell_exec')!;
  const active = [writeTool, shellTool];

  const fenced = '```json\n' + JSON.stringify({ tool: 'fs_write_file', args: writeTool.sampleArgs }) + '\n```';
  const okRev = validateToolCall(fenced, active);
  assert.equal(okRev.valid, true);
  assert.equal(okRev.extractedFromFence, true);
  assert.equal(okRev.mode, 'reversible_snapshot');
  assert.ok(okRev.snapshot);
  assert.ok(okRev.snapshot!.diff.length > 0);

  const okIrr = validateToolCall(JSON.stringify({ tool: 'shell_exec', args: shellTool.sampleArgs }), active);
  assert.equal(okIrr.valid, true);
  assert.equal(okIrr.mode, 'irreversible_gate');
  assert.ok(okIrr.confirmGate);
  assert.equal(okIrr.confirmGate!.status, 'pending');

  const badJson = validateToolCall('{tool: broken', active);
  assert.equal(badJson.valid, false);
  assert.equal(badJson.issues[0].code, 'INVALID_JSON');
  assert.ok(badJson.retryPrompt && !badJson.retryPrompt.includes('SyntaxError'));

  const missing = validateToolCall(JSON.stringify({ tool: 'fs_write_file', args: { path: 'a.md' } }), active);
  assert.equal(missing.valid, false);
  assert.ok(missing.issues.some((i) => i.code === 'MISSING_REQUIRED_FIELD' && i.field === 'content'));

  const wrongType = validateToolCall(JSON.stringify({ tool: 'shell_exec', args: { command: 12345 } }), active);
  assert.equal(wrongType.valid, false);
  assert.ok(wrongType.issues.some((i) => i.code === 'TYPE_MISMATCH' && i.field === 'command'));

  const unknown = validateToolCall(JSON.stringify({ tool: 'git_log', args: {} }), active);
  assert.equal(unknown.valid, false);
  assert.ok(unknown.issues.some((i) => i.code === 'UNKNOWN_TOOL'));
});

test('benchmark runs all 15 tasks (10 core + 5 unseen paraphrased) honestly with null live Ollama fields', () => {
  const report = runCompilerBenchmark(3);
  assert.equal(report.taskCount, 15);
  assert.equal(report.totals.coreSuite.taskCount, 10);
  assert.equal(report.totals.unseenSuite.taskCount, 5);
  assert.equal(report.registryToolCount, 40);
  assert.equal(report.totals.live_avg_latency_ms, null);
  assert.equal(report.totals.live_pass_rate, null);
  assert.equal(report.liveOllama, null);
  assert.ok(report.totals.totalCompiledTokens < report.totals.totalRegistryRawTokens);

  for (const t of report.tasks) {
    assert.equal(t.live_latency_ms, null);
    assert.equal(t.live_pass_rate, null);
    assert.equal(t.live_prompt_eval_count, null);
  }
});

test('ollamaClient prompt builders emit compact minified JSON payloads', () => {
  const rawPrompt = buildRawModePrompt('check git diff', TOOL_REGISTRY);
  const compiled = [compileToolSchema(TOOL_REGISTRY.find((t) => t.name === 'git_diff')!)];
  const compiledPrompt = buildCompiledModePrompt('check git diff', compiled);
  assert.ok(compiledPrompt.length < rawPrompt.length);
  assert.ok(compiledPrompt.includes(compiled[0].hint));
});
