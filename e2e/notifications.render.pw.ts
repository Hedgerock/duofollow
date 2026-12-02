import { expect, test } from 'playwright/test';

import { connectorCommands, openComparison } from '@duofollow/e2e/connector-fixture';
import { installProbe, notify } from '@duofollow/e2e/performance/probe';

import type { Page } from 'playwright/test';

async function openWithClock(page: Page) {
  await page.clock.install();
  await installProbe(page);
  await openComparison(page, { activeAccount: true });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
}

test('the real notification provider drains a burst in FIFO order with at most three visible', async ({
  page,
}) => {
  await openWithClock(page);
  await page.evaluate(() => {
    for (let index = 0; index < 100; index++)
      window.__duofollowPerformance.notifications!.notify({
        kind: 'info',
        title: `Burst ${index}`,
      });
  });
  const toasts = page.locator('.toast');
  for (let index = 0; index < 100; index++) {
    await expect(toasts).toHaveCount(Math.min(3, 100 - index));
    await expect(toasts.first().locator('strong')).toHaveText(`Burst ${index}`);
    await toasts.first().getByRole('button').click({ force: true });
  }
  await expect(toasts).toHaveCount(0);
  expect(
    (await connectorCommands(page)).filter((type) => type === 'GET_FOLLOWING_SUMMARY'),
  ).toHaveLength(1);
});

for (const [kind, duration] of [
  ['info', 5500],
  ['success', 6500],
  ['error', 9500],
] as const) {
  test(`the real ${kind} toast expires after its configured lifetime`, async ({ page }) => {
    await openWithClock(page);
    await notify(page, 'Lifetime', { kind });
    const toast = page.locator('.toast');
    await expect(toast).toBeVisible();
    await page.clock.runFor(duration - 100);
    await expect(toast).toBeVisible();
    await page.clock.runFor(200);
    await expect(toast).toHaveCount(0);
  });
}

test('replacing a group cancels the previous toast lifetime and preserves its queue position', async ({
  page,
}) => {
  await openWithClock(page);
  await notify(page, 'Loading', { group: 'comparison' });
  await notify(page, 'Other');
  await expect(page.locator('.toast strong')).toHaveText(['Loading', 'Other']);
  await page.clock.runFor(4000);
  await notify(page, 'Finished', { kind: 'success', group: 'comparison' });
  await expect(page.locator('.toast strong')).toHaveText(['Finished', 'Other']);
  await page.clock.runFor(2000);
  await expect(page.locator('.toast strong')).toHaveText(['Finished']);
  await page.clock.runFor(4400);
  await expect(page.locator('.toast strong')).toHaveText(['Finished']);
  await page.clock.runFor(200);
  await expect(page.locator('.toast')).toHaveCount(0);
});

test('hover and keyboard focus pause the same remaining lifetime', async ({ page }) => {
  await openWithClock(page);
  await notify(page, 'Paused', { kind: 'error' });
  const toast = page.locator('.toast');
  const close = toast.getByRole('button');
  await expect(toast).toBeVisible();
  await page.clock.runFor(1000);
  await toast.hover({ force: true });
  await expect(toast.locator('.toast-progress-fill')).toHaveCSS('animation-play-state', 'paused');
  await close.focus();
  await page.mouse.move(0, 0);
  await page.clock.runFor(20_000);
  await expect(toast).toBeVisible();
  await expect(toast.locator('.toast-progress-fill')).toHaveCSS('animation-play-state', 'paused');
  await page.getByRole('searchbox').focus();
  await expect(toast.locator('.toast-progress-fill')).toHaveCSS('animation-play-state', 'running');
  await page.clock.runFor(8400);
  await expect(toast).toBeVisible();
  await page.clock.runFor(200);
  await expect(toast).toHaveCount(0);
});

test('navigation removes comparison status notices, retains errors and clears the queue on language change', async ({
  page,
}) => {
  await openWithClock(page);
  await notify(page, 'Comparison status', { group: 'comparison', kind: 'success' });
  await notify(page, 'Operation failed', { group: 'unfollow', kind: 'error' });
  await notify(page, 'Other notice', { group: 'other' });
  await page.getByRole('link', { name: 'Settings', exact: true }).press('Enter');
  await expect(page.locator('.toast-stack')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to comparison', exact: true }).press('Enter');
  await expect(page.locator('.toast strong')).toHaveText(['Operation failed', 'Other notice']);
  await page.locator('.topbar .language-select').selectOption('uk');
  await expect(page.locator('.toast')).toHaveCount(0);
  expect(
    (await connectorCommands(page)).filter((type) => type === 'GET_FOLLOWING_SUMMARY'),
  ).toHaveLength(1);
});
