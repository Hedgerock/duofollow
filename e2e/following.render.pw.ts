import { expect, test } from 'playwright/test';

import { connectorCommands, openComparison } from '@duofollow/e2e/connector-fixture';
import {
  counters,
  delta,
  frames,
  installProbe,
  notify,
  verifyProbe,
} from '@duofollow/e2e/performance/probe';

import type { Page } from 'playwright/test';

const derivations = ['derive:viewUsers', 'derive:orderedUsers', 'derive:visibleFollowing'];
function expectNotificationIsolation(changes: Record<string, number>) {
  for (const name of [
    ...derivations,
    'VirtualFollowingList',
    'FollowingRow',
    'SiteLayout',
    'SiteLayoutContent',
    'App',
    'Workspace',
    'SiteHeader',
    'SettingsPage',
    'WorkspaceHeader',
    'ComparisonHero',
    'ComparisonStats',
    'FollowingPanel',
    'FollowingControls',
    'WorkspaceDialogs',
  ])
    expect(changes[name] ?? 0, name).toBe(0);
}
async function comparisons(page: Page) {
  return (await connectorCommands(page)).filter((type) => type === 'GET_FOLLOWING_SUMMARY').length;
}

for (const profileCount of [1_000, 10_000]) {
  test(`notifications preserve memoized list work with ${profileCount} profiles`, async ({
    page,
  }, testInfo) => {
    await installProbe(page);
    await openComparison(page, { profileCount, activeAccount: true });
    await verifyProbe(page);
    await frames(page);
    const records: { name: string; changes: Record<string, number> }[] = [];
    const record = async (name: string, action: () => Promise<unknown>) => {
      const before = await counters(page);
      await action();
      await frames(page);
      const changes = delta(before, await counters(page));
      expectNotificationIsolation(changes);
      if (name !== 'css-progress') {
        expect(changes.NotificationProvider).toBeGreaterThan(0);
        expect(changes.WorkspaceNotifications).toBeGreaterThan(0);
      }
      expect(await page.locator('[data-following-id]').count()).toBeLessThanOrEqual(24);
      expect(await comparisons(page)).toBe(1);
      records.push({ name, changes });
    };
    await record('notice-added', () => notify(page, 'Render invariant'));
    await expect(page.locator('.toast strong')).toHaveText('Render invariant');
    const progress = page.locator('.toast-progress-fill');
    const started = await progress.evaluate(
      (element) => element.getAnimations()[0].currentTime as number,
    );
    await record('css-progress', () =>
      expect
        .poll(() =>
          progress.evaluate((element) => element.getAnimations()[0].currentTime as number),
        )
        .toBeGreaterThan(started + 500),
    );
    await record('notice-dismissed', () =>
      page.getByRole('button', { name: 'Dismiss notification “Render invariant”' }).click(),
    );
    await expect(page.locator('.toast')).toHaveCount(0);
    // A short sequence also protects queue turnover without traversing all profiles.
    for (let index = 0; index < 3; index += 1) {
      await record(`queue-add-${index}`, () => notify(page, `Queued ${index}`));
      await record(`queue-dismiss-${index}`, () =>
        page.getByRole('button', { name: `Dismiss notification “Queued ${index}”` }).click(),
      );
    }
    await testInfo.attach('render-invariants', {
      body: JSON.stringify({ profileCount, records }),
      contentType: 'application/json',
    });
  });

  test(`dialogs and navigation preserve comparison state with ${profileCount} profiles`, async ({
    page,
  }, testInfo) => {
    await installProbe(page);
    const panel = await openComparison(page, { profileCount, activeAccount: true });
    await verifyProbe(page);
    const search = panel.getByRole('searchbox');
    const sort = panel.getByRole('combobox', { name: 'Sort follows' });
    const list = panel.locator('.virtual-following');
    const views = panel.getByRole('group', { name: 'Show follows' });
    await views.getByRole('button', { name: 'Non-mutual', exact: true }).click();
    await sort.selectOption('name-desc');
    await search.fill('profile');
    await list.evaluate((element) => {
      element.scrollTop = (element.scrollHeight - element.clientHeight) * 0.5;
    });
    await frames(page);
    const userId = await list
      .locator('.profile-card-unfollow')
      .first()
      .evaluate(
        (button) => button.closest<HTMLElement>('[data-following-id]')!.dataset.followingId,
      );
    const trigger = list.locator(`[data-following-id="${userId}"] .profile-card-unfollow`);
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await frames(page);
    const position = await list.evaluate((element) => element.scrollTop);
    const before = await counters(page);
    const dialog = page.getByRole('dialog', { name: 'Unfollow this user?' });
    await trigger.click();
    await expect(dialog).toBeVisible();
    await notify(page, 'Notice during dialog');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    expect(
      Math.abs((await list.evaluate((element) => element.scrollTop)) - position),
    ).toBeLessThanOrEqual(1);
    await expect(search).toHaveValue('profile');
    await expect(sort).toHaveValue('name-desc');
    await expect(views.getByRole('button', { name: 'Non-mutual', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const changes = delta(before, await counters(page));
    for (const name of derivations) expect(changes[name] ?? 0, name).toBe(0);
    await page.getByRole('button', { name: 'Dismiss notification “Notice during dialog”' }).click();
    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    expect(
      Math.abs((await list.evaluate((element) => element.scrollTop)) - position),
    ).toBeLessThanOrEqual(1);
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await frames(page);
    const settingsBefore = await counters(page);
    await notify(page, 'Settings invariant');
    await frames(page);
    const settingsChanges = delta(settingsBefore, await counters(page));
    expectNotificationIsolation(settingsChanges);
    expect(settingsChanges.NotificationProvider).toBeGreaterThan(0);
    await page.getByRole('link', { name: 'Back to comparison', exact: true }).click();
    await expect(search).toHaveValue('profile');
    await expect(sort).toHaveValue('name-desc');
    await expect(views.getByRole('button', { name: 'Non-mutual', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await comparisons(page)).toBe(1);
    expect(await list.locator('[data-following-id]').count()).toBeLessThanOrEqual(24);
    const commands = await connectorCommands(page);
    expect(
      commands.some(
        (type) => type.includes('REQUEST_UNFOLLOW') || type === 'CONFIRM_QUICK_UNFOLLOW',
      ),
    ).toBe(false);
    await testInfo.attach('render-invariants', {
      body: JSON.stringify({
        profileCount,
        dialogChanges: changes,
        settingsChanges,
        comparisons: await comparisons(page),
      }),
      contentType: 'application/json',
    });
  });

  for (const transition of ['revoke', 'switch'] as const) {
    test(`${transition} clears previous data with ${profileCount} profiles`, async ({ page }) => {
      await installProbe(page);
      await openComparison(page, { profileCount, activeAccount: true, holdRefresh: true });
      await verifyProbe(page);
      await notify(page, 'Old account notice');
      await expect(page.locator('.toast')).toContainText('Old account notice');
      await page.evaluate((transition) => {
        const runtime = Reflect.get(window, 'chrome').runtime;
        const send = runtime.sendMessage.bind(runtime);
        Reflect.set(
          runtime,
          'sendMessage',
          (id: string, message: { type: string }, reply: (value: unknown) => void) => {
            if (message.type !== 'GET_DUOLINGO_ACCESS') return send(id, message, reply);
            Reflect.get(window, '__duofollowTestCommands').push(message.type);
            queueMicrotask(() =>
              reply(
                transition === 'revoke'
                  ? { session: 'consent-required' }
                  : {
                      session: 'ready',
                      sessionUserId: 99,
                      account: { userId: 99, username: 'changed_account', picture: null },
                    },
              ),
            );
          },
        );
        window.dispatchEvent(new Event('focus'));
      }, transition);
      await expect(page.locator('[data-following-id]')).toHaveCount(0);
      await expect(page.locator('.topbar-profile')).toHaveCount(0);
      await expect(page.locator('.toast', { hasText: 'Old account notice' })).toHaveCount(0);
      if (transition === 'switch') {
        await expect(page.locator('.connected-account-profile')).toContainText('@changed_account');
        await expect(page.locator('.comparison-results')).toHaveAttribute('aria-busy', 'true');
        expect(await comparisons(page)).toBe(2);
      } else {
        await expect(
          page.getByRole('dialog', { name: 'Connect Duolingo', exact: true }),
        ).toBeVisible();
        expect(await comparisons(page)).toBe(1);
      }
    });
  }
}
