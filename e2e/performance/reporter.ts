import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import type { FullResult, Reporter, TestCase, TestResult } from 'playwright/types/testReporter';

/** Keeps failed or incomplete runs separate from accepted baseline data. */
export default class PerformanceReporter implements Reporter {
  private readonly path = resolve('test-results/performance-report.json');
  private startedAt = '';
  private records: { test: string; status: string; attachments: unknown[]; errors: string[] }[] =
    [];
  onBegin() {
    this.startedAt = new Date().toISOString();
    this.records = [];
    rmSync(this.path, { force: true });
  }
  onTestEnd(test: TestCase, result: TestResult) {
    const attachments = result.attachments
      .filter(({ name }) => ['performance-baseline', 'render-invariants'].includes(name))
      .map(({ body, path }) => JSON.parse(body?.toString('utf8') ?? readFileSync(path!, 'utf8')));
    this.records.push({
      test: test.titlePath().join(' > '),
      status: result.status,
      attachments,
      errors: result.errors.map(({ message }) => message ?? 'Unknown failure'),
    });
  }
  onEnd(result: FullResult) {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(
      this.path,
      JSON.stringify(
        {
          schemaVersion: 1,
          startedAt: this.startedAt,
          completedAt: new Date().toISOString(),
          status: result.status,
          acceptedAsBaseline: false,
          records: this.records,
        },
        null,
        2,
      ) + '\n',
    );
  }
}
