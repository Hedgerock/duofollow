import { rmSync, writeFileSync } from 'node:fs';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import PerformanceReporter from '@duofollow/e2e/performance/reporter';

import type { FullResult, TestCase, TestResult } from 'playwright/types/testReporter';

vi.mock('node:fs', () => ({
  mkdirSync: vi.fn(),
  readFileSync: vi.fn(),
  rmSync: vi.fn(),
  writeFileSync: vi.fn(),
}));
beforeEach(() => vi.clearAllMocks());

const testCase = { titlePath: () => ['baseline', '10k profiles'] } as TestCase;
const result = (status: 'passed' | 'failed') =>
  ({
    status,
    attachments: [
      {
        name: 'performance-baseline',
        contentType: 'application/json',
        body: Buffer.from(JSON.stringify({ profileCount: 10_000 })),
      },
    ],
    errors: status === 'failed' ? [{ message: 'fixture failure' }] : [],
  }) as TestResult;
const report = () => JSON.parse(vi.mocked(writeFileSync).mock.calls[0][1] as string);

describe('performance report acceptance boundary', () => {
  it('replaces stale reports and records timestamps without automatically approving budgets', () => {
    const reporter = new PerformanceReporter();
    reporter.onBegin();
    reporter.onTestEnd(testCase, result('passed'));
    reporter.onEnd({ status: 'passed' } as FullResult);
    expect(rmSync).toHaveBeenCalledWith(expect.stringContaining('performance-report.json'), {
      force: true,
    });
    expect(report()).toMatchObject({
      status: 'passed',
      acceptedAsBaseline: false,
      records: [{ status: 'passed', attachments: [{ profileCount: 10_000 }] }],
    });
    expect(Number.isFinite(Date.parse(report().startedAt))).toBe(true);
    expect(Date.parse(report().completedAt)).toBeGreaterThanOrEqual(Date.parse(report().startedAt));
  });

  it('keeps an attached measurement unsuccessful after a failed assertion', () => {
    const reporter = new PerformanceReporter();
    reporter.onBegin();
    reporter.onTestEnd(testCase, result('failed'));
    reporter.onEnd({ status: 'failed' } as FullResult);
    expect(report()).toMatchObject({
      status: 'failed',
      acceptedAsBaseline: false,
      records: [{ status: 'failed', errors: ['fixture failure'] }],
    });
  });

  it('does not turn an incomplete run into a baseline', () => {
    const reporter = new PerformanceReporter();
    reporter.onBegin();
    reporter.onEnd({ status: 'timedout' } as FullResult);
    expect(report()).toMatchObject({ status: 'timedout', acceptedAsBaseline: false, records: [] });
  });
});
