import { expect, test } from 'playwright/test';

import { connectorCommands, openComparison } from '@duofollow/e2e/connector-fixture';
import {
  counters,
  delta,
  frames,
  installProbe,
  verifyProbe,
} from '@duofollow/e2e/performance/probe';

for (const profileCount of [1_000, 10_000]) {
  test(`workspace sections isolate filters and preserve dialog state with ${profileCount} profiles`, async ({
    page,
  }, info) => {
    await installProbe(page);
    const panel = await openComparison(page, { profileCount, activeAccount: true });
    await verifyProbe(page);
    await frames(page);
    const records: { name: string; changes: Record<string, number> }[] = [];
    const filter = async (name: string, action: () => Promise<unknown>) => {
      const before = await counters(page);
      await action();
      await frames(page);
      const changes = delta(before, await counters(page));
      for (const component of [
        'WorkspaceHeader',
        'SiteHeader',
        'ComparisonHero',
        'ComparisonStats',
        'WorkspaceDialogs',
        'WorkspaceNotifications',
        'NotificationViewport',
      ])
        expect(changes[component] ?? 0, `${name}: ${component}`).toBe(0);
      expect(changes.FollowingPanel, name).toBeGreaterThan(0);
      expect(changes.FollowingControls, name).toBeGreaterThan(0);
      records.push({ name, changes });
    };
    const search = panel.getByRole('searchbox');
    await filter('search', () => search.fill('profile_00042'));
    await expect(panel.locator('[data-following-id="42"]')).toBeVisible();
    await filter('clear', () => search.fill(''));
    await filter('sort', () =>
      panel.getByRole('combobox', { name: 'Sort follows' }).selectOption('name-desc'),
    );
    const views = panel.getByRole('group', { name: 'Show follows' });
    await filter('view', () =>
      views.getByRole('button', { name: 'Non-mutual', exact: true }).click(),
    );
    const list = panel.locator('.virtual-following');
    const trigger = list.locator('.profile-card-unfollow').first();
    await trigger.focus();
    const beforeOpen = await counters(page);
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Unfollow this user?' });
    await expect(dialog).toBeVisible();
    await frames(page);
    const opened = delta(beforeOpen, await counters(page));
    for (const component of [
      'WorkspaceHeader',
      'SiteHeader',
      'ComparisonStats',
      'FollowingControls',
    ])
      expect(opened[component] ?? 0, `open: ${component}`).toBe(0);
    expect(opened.WorkspaceDialogs).toBeGreaterThan(0);
    const position = await list.evaluate((element) => element.scrollTop);
    const beforeCancel = await counters(page);
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await frames(page);
    const cancelled = delta(beforeCancel, await counters(page));
    for (const component of [
      'WorkspaceHeader',
      'SiteHeader',
      'ComparisonHero',
      'ComparisonStats',
      'FollowingPanel',
      'FollowingControls',
    ])
      expect(cancelled[component] ?? 0, `cancel: ${component}`).toBe(0);
    expect(cancelled.WorkspaceDialogs).toBeGreaterThan(0);
    expect(await list.evaluate((element) => element.scrollTop)).toBe(position);
    expect(await list.locator('[data-following-id]').count()).toBeLessThanOrEqual(24);
    const commands = await connectorCommands(page);
    expect(commands.filter((type) => type === 'GET_FOLLOWING_SUMMARY')).toHaveLength(1);
    expect(
      commands.some((type) =>
        ['REQUEST_UNFOLLOW', 'REQUEST_QUICK_UNFOLLOW', 'CONFIRM_QUICK_UNFOLLOW'].includes(type),
      ),
    ).toBe(false);
    records.push(
      { name: 'dialog-open', changes: opened },
      { name: 'dialog-cancel', changes: cancelled },
    );
    await info.attach('render-invariants', {
      body: JSON.stringify({ profileCount, records }),
      contentType: 'application/json',
    });
  });
}

test('memoized sections apply a new language and keep theme actions current', async ({
  page,
}, info) => {
  await installProbe(page);
  const panel = await openComparison(page, { activeAccount: true });
  await verifyProbe(page);
  await frames(page);
  const previousHeading = await page.locator('.hero h1').innerText();
  const previousLabel = await page.locator('.stats article').first().locator('span').innerText();
  const previousSearch = await panel.getByRole('searchbox').getAttribute('placeholder');
  const before = await counters(page);
  await page.locator('.topbar .language-select').selectOption('uk');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.locator('.hero h1')).not.toHaveText(previousHeading);
  await expect(page.locator('.stats article').first().locator('span')).not.toHaveText(
    previousLabel,
  );
  await expect(panel.getByRole('searchbox')).not.toHaveAttribute('placeholder', previousSearch!);
  await frames(page);
  const languageChanges = delta(before, await counters(page));
  for (const component of [
    'WorkspaceHeader',
    'ComparisonHero',
    'ComparisonStats',
    'FollowingPanel',
    'FollowingControls',
    'WorkspaceDialogs',
  ])
    expect(languageChanges[component], component).toBeGreaterThan(0);
  await page.locator('.topbar button.theme-toggle').click();
  await expect(page.locator('.page')).toHaveAttribute('data-theme', 'light');
  await page.locator('.topbar button.theme-toggle').click();
  await expect(page.locator('.page')).toHaveAttribute('data-theme', 'dark');
  expect(
    (await connectorCommands(page)).filter((type) => type === 'GET_FOLLOWING_SUMMARY'),
  ).toHaveLength(1);
  await info.attach('render-invariants', {
    body: JSON.stringify({ languageChanges }),
    contentType: 'application/json',
  });
});
