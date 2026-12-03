import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import {
  instrumentSource,
  performanceInstrumentation,
  performanceLabels,
} from '@duofollow/scripts/performance-instrumentation';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('performance instrumentation boundary', () => {
  it('counts an invocation without changing its return value', () => {
    const result = instrumentSource('function Workspace() { return 42; }', 'src/App.tsx')!;
    const calls: string[] = [];
    expect(
      runInNewContext(result.code + ';Workspace()', {
        __duofollowPerformance: { hit: (label: string) => calls.push(label) },
      }),
    ).toBe(42);
    expect(calls).toEqual(['Workspace']);
    expect(runInNewContext(result.code + ';Workspace()')).toBe(42);
  });

  it.each([false, true])(
    'keeps useMemo early returns and exceptions intact (throw: %s)',
    (shouldThrow) => {
      const source = `function useFollowingComparison() { const viewUsers = useMemo(() => { if (shouldThrow) throw new Error('fixture'); return [42]; }, []); return viewUsers; }`;
      const result = instrumentSource(source, 'src/following/useFollowingComparison.ts')!;
      const calls: string[] = [],
        durations: number[] = [];
      const context = {
        shouldThrow,
        performance: { now: () => 1 },
        useMemo: (callback: () => unknown) => callback(),
        __duofollowPerformance: {
          hit: (name: string) => calls.push(name),
          derived: (_: string, ms: number) => durations.push(ms),
        },
      };
      const run = () => runInNewContext(result.code + ';useFollowingComparison()', context);
      if (shouldThrow) expect(run).toThrow('fixture');
      else expect(run()).toEqual([42]);
      expect(calls).toEqual(['derive:viewUsers']);
      expect(durations).toEqual([0]);
    },
  );

  it('requires an explicit review when the memo callback changes shape', () => {
    expect(() =>
      instrumentSource(
        'const viewUsers = useMemo(() => [], []);',
        'src/following/useFollowingComparison.ts',
      ),
    ).toThrow('block body');
    expect(() =>
      instrumentSource('function Workspace() {} function Workspace() {}', 'src/App.tsx'),
    ).toThrow('Duplicate');
  });

  it('finds every target in current sources and preserves memo wrappers', () => {
    const files = [
      'src/App.tsx',
      'src/following/workspace/WorkspaceHeader.tsx',
      'src/following/workspace/ComparisonHero.tsx',
      'src/following/workspace/ComparisonStats.tsx',
      'src/following/workspace/FollowingPanel.tsx',
      'src/following/workspace/FollowingControls.tsx',
      'src/following/workspace/WorkspaceDialogs.tsx',
      'src/following/workspace/ConnectionNotice.tsx',
      'src/SiteLayout.tsx',
      'src/VirtualFollowingList.tsx',
      'src/notifications.tsx',
      'src/pages/SettingsPage.tsx',
      'src/following/useFollowingComparison.ts',
    ];
    const labels = [];
    for (const name of files) {
      const result = instrumentSource(readFileSync(resolve(root, name), 'utf8'), name)!;
      labels.push(...result.labels);
      const syntax = ts.transpileModule(result.code, {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX },
        reportDiagnostics: true,
      });
      expect(syntax.diagnostics).toEqual([]);
      if (name.includes('/workspace/'))
        expect(result.code).toContain('memo(function ' + name.split('/').at(-1)!.slice(0, -4));
      if (name.includes('VirtualFollowingList')) {
        expect(result.code).toContain('memo(function FollowingRow');
        expect(result.code).toContain('memo(function VirtualFollowingList');
      }
    }
    expect(labels.sort()).toEqual([...performanceLabels].sort());
  });

  it('leaves unrelated modules untouched', () => {
    expect(instrumentSource('function Workspace() {}', 'src/unrelated.ts')).toBeNull();
  });

  it.each(['production', 'development', 'test'])('does not instrument %s bundles', (mode) => {
    const plugin = performanceInstrumentation();
    const configure = plugin.configResolved as (config: { root: string; mode: string }) => void;
    const transform = plugin.transform as (source: string, id: string) => unknown;
    configure({ root: '/repo', mode });
    expect(transform('function Workspace() {}', '/repo/src/App.tsx')).toBeUndefined();
  });
});
