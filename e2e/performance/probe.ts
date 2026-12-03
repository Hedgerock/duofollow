import { arch, cpus, platform, release, totalmem } from 'node:os';
import { dirname } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { expect } from 'playwright/test';

import {
  sourceFingerprint,
  sourceFingerprintVersion,
} from '@duofollow/scripts/performance-identity';
import { performanceLabels } from '@duofollow/scripts/performance-instrumentation';

import type { NotificationInput } from '@duofollow/src/notifications';
import type { Browser, Page } from 'playwright/test';

export interface Probe {
  counts: Record<string, number>;
  derivedMs: Record<string, number>;
  firstRowsMs: number | null;
  notifications?: { notify: (input: NotificationInput) => void; clear: () => void };
  hit: (name: string) => void;
  derived: (name: string, ms: number) => void;
}
declare global {
  interface Window {
    __duofollowPerformance: Probe;
  }
}

export async function installProbe(page: Page) {
  await verifyBuild(page);
  await page.addInitScript(() => {
    const probe: Probe = {
      counts: {},
      derivedMs: {},
      firstRowsMs: null,
      hit(name) {
        this.counts[name] = (this.counts[name] ?? 0) + 1;
      },
      derived(name, ms) {
        this.derivedMs[name] = (this.derivedMs[name] ?? 0) + ms;
      },
    };
    window.__duofollowPerformance = probe;
    const observer = new MutationObserver(() => {
      if (!document.querySelector('[data-following-id]')) return;
      observer.disconnect();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          probe.firstRowsMs = performance.now();
        }),
      );
    });
    observer.observe(document, { childList: true, subtree: true });
  });
}

async function verifyBuild(page: Page) {
  const response = await page.request.get('/duofollow/performance-build.json');
  expect(response.ok(), 'The dedicated performance build is required').toBe(true);
  const build = await response.json();
  expect(build.buildMode).toBe('performance');
  expect(
    build.sourceFingerprintVersion,
    'Rebuild assets made with an older fingerprint scheme',
  ).toBe(sourceFingerprintVersion);
  expect(build.extensionConfigured, 'Build with the configured test extension ID').toBe(true);
  expect(build.labels).toEqual(performanceLabels);
  const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
  expect(build.sourceFingerprint, 'Rebuild stale performance assets').toBe(sourceFingerprint(root));
  return build;
}

export async function verifyProbe(page: Page) {
  const build = await verifyBuild(page);
  const counts = await counters(page);
  for (const name of [
    'WorkspaceHeader',
    'ComparisonHero',
    'ComparisonStats',
    'FollowingPanel',
    'FollowingControls',
    'WorkspaceDialogs',
    'SiteLayoutContent',
    'NotificationProvider',
    'WorkspaceNotifications',
    'Workspace',
    'SiteHeader',
    'VirtualFollowingList',
    'FollowingRow',
    'derive:viewUsers',
    'derive:orderedUsers',
    'derive:visibleFollowing',
  ])
    expect(counts[name], `Missing actual runtime counter: ${name}`).toBeGreaterThan(0);
  return build;
}

export function counters(page: Page) {
  return page.evaluate(() => ({ ...window.__duofollowPerformance.counts }));
}

export function delta(before: Record<string, number>, after: Record<string, number>) {
  return Object.fromEntries(
    Object.keys(after).map((name) => [name, after[name] - (before[name] ?? 0)]),
  );
}

export async function frames(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

export function notify(
  page: Page,
  title: string,
  input: Partial<Omit<NotificationInput, 'title'>> = {},
) {
  return page.evaluate(
    ({ title, input }) => {
      const controls = window.__duofollowPerformance.notifications;
      if (!controls) throw new Error('Missing notification probe controls');
      controls.notify({ kind: 'info', ...input, title });
    },
    { title, input },
  );
}

export async function runEnvironment(page: Page, browser: Browser, cpuRate: number) {
  return {
    host: {
      platform: platform(),
      osRelease: release(),
      arch: arch(),
      cpu: cpus()[0]?.model ?? null,
      logicalCpus: cpus().length,
      ramBytes: totalmem(),
    },
    node: process.version,
    browser: browser.version(),
    cpuRate,
    classification:
      cpuRate === 1
        ? 'measured host; no hardware class inferred'
        : 'synthetic CPU slowdown; not a low-end device claim',
    notes: process.env.DUOFOLLOW_PERF_NOTES?.trim() || null,
    browserSettings: await page.evaluate(() => ({
      userAgent: navigator.userAgent,
      viewport: { width: innerWidth, height: innerHeight },
      deviceScaleFactor: devicePixelRatio,
      language: navigator.language,
      textSize: document.querySelector('.page')?.getAttribute('data-font-size'),
      font: document.querySelector('.page')?.getAttribute('data-font-family'),
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    })),
  };
}
