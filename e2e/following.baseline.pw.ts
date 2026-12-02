import process from 'node:process';

import { expect, test } from 'playwright/test';

import { connectorCommands, openComparison } from '@duofollow/e2e/connector-fixture';
import { measureAction } from '@duofollow/e2e/performance/actions';
import {
  frames,
  installProbe,
  runEnvironment,
  verifyProbe,
} from '@duofollow/e2e/performance/probe';
import { distribution, validateMeasuredRuns } from '@duofollow/e2e/performance/statistics';

import type { PerformanceAction } from '@duofollow/e2e/performance/actions';

const sequence: PerformanceAction[] = [
  'search',
  'clear',
  'search-burst',
  'clear',
  'mutual',
  'all',
  'sort',
  'received',
  'scroll',
  'modal-open',
  'notice-add',
  'modal-cancel',
  'notice-progress',
  'notice-close',
  'modal-open',
  'modal-cancel',
  'notice-add',
  'notice-progress',
  'notice-close',
  'settings',
  'return',
  'refresh',
];

for (const profileCount of [1_000, 10_000]) {
  test(`${profileCount} profiles record a warmup and five baseline runs`, async ({
    page,
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    const cpuRate = Number(process.env.DUOFOLLOW_PERF_CPU_RATE ?? 1);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    await installProbe(page);
    await openComparison(page, { profileCount, activeAccount: true });
    const build = await verifyProbe(page);
    const environment = await runEnvironment(page, browser, cpuRate);
    const list = page.locator('.virtual-following');
    async function retainedResources() {
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      const { documents, nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters');
      return { usedJsHeapBytes: usedSize, documents, nodes, jsEventListeners };
    }
    async function cycle(reload: boolean) {
      if (reload) {
        await page.reload();
        await expect(page.getByRole('group', { name: 'Show follows' })).toBeVisible();
        await page
          .getByRole('button', { name: /Dismiss notification “Comparison complete”/ })
          .click();
        await page.getByRole('button', { name: 'All received', exact: true }).click();
      }
      await frames(page);
      const firstRowsMs = await page.evaluate(() => window.__duofollowPerformance.firstRowsMs);
      expect(firstRowsMs).not.toBeNull();
      const measurements = [];
      for (const [index, action] of sequence.entries()) {
        const result = await measureAction(page, action, profileCount);
        expect(result.mountedRows).toBeLessThanOrEqual(24);
        if (action.startsWith('notice-')) {
          for (const name of ['derive:viewUsers', 'derive:orderedUsers', 'derive:visibleFollowing'])
            expect(result.functionCalls[name] ?? 0).toBe(0);
          expect(result.functionCalls.VirtualFollowingList ?? 0).toBe(0);
          expect(result.functionCalls.FollowingRow ?? 0).toBe(0);
        }
        measurements.push({ name: `${String(index + 1).padStart(2, '0')}-${action}`, ...result });
      }
      // Refresh finishes in the saved view and may leave its success toast visible.
      const dismiss = page.getByRole('button', {
        name: /Dismiss notification “Comparison complete”/,
      });
      await expect(dismiss).toBeVisible();
      await dismiss.click();
      await expect(list.locator('[aria-setsize]').first()).toHaveAttribute(
        'aria-setsize',
        String(profileCount),
      );
      await frames(page);
      const commands = await connectorCommands(page);
      expect(commands.filter((type) => type === 'GET_FOLLOWING_SUMMARY')).toHaveLength(2);
      expect(
        commands.some((type) =>
          ['REQUEST_UNFOLLOW', 'REQUEST_QUICK_UNFOLLOW', 'CONFIRM_QUICK_UNFOLLOW'].includes(type),
        ),
      ).toBe(false);
      return { firstRowsMs: firstRowsMs!, measurements, resources: await retainedResources() };
    }
    try {
      const warmup = await cycle(false);
      const runs: Awaited<ReturnType<typeof cycle>>[] = [];
      for (let run = 0; run < 5; run += 1) runs.push(await cycle(true));
      validateMeasuredRuns(runs.map(({ measurements }) => measurements));
      const summary = Object.fromEntries(
        runs[0].measurements.map(({ name }, index) => [
          name,
          {
            elapsedMs: distribution(runs.map((run) => run.measurements[index].elapsedMs)),
            inputStepMs: runs[0].measurements[index].inputStepsMs.length
              ? distribution(runs.flatMap((run) => run.measurements[index].inputStepsMs))
              : null,
          },
        ]),
      );
      const retainedDeltas = runs.map(({ resources }) =>
        Object.fromEntries(
          Object.entries(resources).map(([name, value]) => [
            name,
            value - warmup.resources[name as keyof typeof resources],
          ]),
        ),
      );
      await testInfo.attach('performance-baseline', {
        body: JSON.stringify(
          {
            schemaVersion: 1,
            profileCount,
            avatars: 'initials',
            warmupRuns: 1,
            measuredRuns: 5,
            build,
            environment,
            metrics: {
              elapsed:
                'synthetic DOM event to expected DOM state plus two rAF callbacks; not INP or React commit duration',
              firstRows:
                'navigation start to first mounted rows plus two rAF; warm asset cache after first load',
              frames: 'rAF intervals; over34Ms counts gaps, not actual GPU frame drops',
              memory:
                'post-GC resources after the same interaction cycle; independent of the existing leak-test budgets',
            },
            warmup,
            runs,
            summary,
            firstRowsMs: distribution(runs.map((run) => run.firstRowsMs)),
            retainedDeltas,
            latencyBudget: null,
          },
          null,
          2,
        ),
        contentType: 'application/json',
      });
    } finally {
      await cdp.detach();
    }
  });
}
