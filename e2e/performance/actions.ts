import type { Page } from 'playwright/test';

export type PerformanceAction =
  | 'search'
  | 'search-burst'
  | 'clear'
  | 'mutual'
  | 'all'
  | 'sort'
  | 'received'
  | 'scroll'
  | 'modal-open'
  | 'modal-cancel'
  | 'notice-add'
  | 'notice-progress'
  | 'notice-close'
  | 'settings'
  | 'return'
  | 'refresh';

/** Measures browser-side synthetic events through the second rAF after the expected DOM state. */
export function measureAction(page: Page, action: PerformanceAction, total: number) {
  return page.evaluate(
    async ({ action, total }) => {
      const probe = window.__duofollowPerformance;
      const before = { ...probe.counts },
        derivedBefore = { ...probe.derivedMs };
      const tasks: number[] = [],
        gaps: number[] = [],
        inputStepsMs: number[] = [];
      const observer = PerformanceObserver.supportedEntryTypes.includes('longtask')
        ? new PerformanceObserver((entries) =>
            tasks.push(...entries.getEntries().map((entry) => entry.duration)),
          )
        : null;
      observer?.observe({ type: 'longtask' });
      let running = true,
        frame: number,
        last: number | undefined;
      const tick = (time: number) => {
        if (last !== undefined) gaps.push(time - last);
        last = time;
        if (running) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      let peakRows = 0;
      const rows = () => document.querySelectorAll('[data-following-id]').length;
      const twoFrames = () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      const wait = async (condition: () => boolean) => {
        const deadline = performance.now() + 10_000;
        while (!condition()) {
          if (performance.now() > deadline) throw new Error(`Timed out waiting for ${action}`);
          await new Promise(requestAnimationFrame);
        }
      };
      const find = <T extends HTMLElement>(selector: string) => {
        const element = document.querySelector<T>(selector);
        if (!element) throw new Error(`Missing ${selector} for ${action}`);
        return element;
      };
      const button = (label: string) => {
        const element = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
          (item) => item.textContent?.trim() === label,
        );
        if (!element) throw new Error(`Missing button ${label}`);
        element.click();
      };
      const size = () =>
        document.querySelector('[data-following-id]')?.getAttribute('aria-setsize');
      const started = performance.now();
      let settled = false;
      try {
        switch (action) {
          case 'search':
          case 'search-burst':
          case 'clear': {
            const input = find<HTMLInputElement>('input[type="search"]');
            const term = action === 'clear' ? '' : 'profile_00042';
            const entries =
              action === 'search-burst'
                ? [...term].map((_, index) => term.slice(0, index + 1))
                : [term];
            for (const entry of entries) {
              const stepStarted = performance.now(),
                previous = probe.counts['derive:visibleFollowing'];
              Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
                input,
                entry,
              );
              input.dispatchEvent(new Event('input', { bubbles: true }));
              await wait(() => probe.counts['derive:visibleFollowing'] > previous);
              await twoFrames();
              inputStepsMs.push(performance.now() - stepStarted);
            }
            await wait(
              () =>
                (probe.counts['derive:visibleFollowing'] ?? 0) >
                  (before['derive:visibleFollowing'] ?? 0) &&
                size() === String(action === 'clear' ? total : 1),
            );
            settled = true;
            break;
          }
          case 'mutual':
          case 'all':
            button(action === 'mutual' ? 'Mutual' : 'All received');
            await wait(
              () => size() === String(action === 'all' ? total : Math.floor((total + 1) / 3)),
            );
            break;
          case 'sort':
          case 'received': {
            const select = find<HTMLSelectElement>('.following-sort');
            select.value = action === 'sort' ? 'name-asc' : 'received';
            select.dispatchEvent(new Event('change', { bubbles: true }));
            await wait(
              () =>
                (probe.counts['derive:orderedUsers'] ?? 0) > (before['derive:orderedUsers'] ?? 0),
            );
            break;
          }
          case 'scroll': {
            const list = find<HTMLUListElement>('.virtual-following');
            for (const position of [0.25, 0.75, 1, 0.5, 0]) {
              list.scrollTop = (list.scrollHeight - list.clientHeight) * position;
              await twoFrames();
              const row = find<HTMLElement>('[data-following-id]');
              const index = Math.floor(list.scrollTop / row.getBoundingClientRect().height) + 1;
              await wait(() => !!list.querySelector(`[aria-posinset="${index}"]`));
              peakRows = Math.max(peakRows, rows());
            }
            settled = true;
            break;
          }
          case 'modal-open':
            find<HTMLButtonElement>('[data-following-id="4"] .profile-card-unfollow').click();
            await wait(() => find<HTMLDialogElement>('.unfollow-dialog').open);
            break;
          case 'modal-cancel':
            button('Cancel');
            await wait(() => !find<HTMLDialogElement>('.unfollow-dialog').open);
            break;
          case 'notice-add':
            if (!probe.notifications) throw new Error('Missing notification controls');
            probe.notifications.notify({ kind: 'info', title: 'Performance notice' });
            await wait(() =>
              [...document.querySelectorAll('.toast strong')].some(
                (element) => element.textContent === 'Performance notice',
              ),
            );
            break;
          case 'notice-progress':
            await new Promise((resolve) => setTimeout(resolve, 1_000));
            break;
          case 'notice-close':
            find<HTMLButtonElement>('.toast-close').click();
            await wait(() => !document.querySelector('.toast'));
            break;
          case 'settings':
            find<HTMLAnchorElement>('a[aria-label="Settings"]').click();
            await wait(
              () =>
                location.pathname.endsWith('/settings/') &&
                !!document.querySelector('.settings-panel'),
            );
            break;
          case 'return':
            find<HTMLAnchorElement>('.information-actions a').click();
            await wait(() => !!document.querySelector('[data-following-id]'));
            break;
          case 'refresh':
            button('Refresh comparison');
            await wait(
              () =>
                (probe.counts['derive:viewUsers'] ?? 0) > (before['derive:viewUsers'] ?? 0) &&
                document.querySelector('.comparison-results')?.getAttribute('aria-busy') ===
                  'false',
            );
            break;
        }
        if (!settled) await twoFrames();
        const elapsedMs = performance.now() - started;
        tasks.push(...(observer?.takeRecords() ?? []).map((entry) => entry.duration));
        return {
          action,
          elapsedMs,
          inputStepsMs,
          functionCalls: Object.fromEntries(
            Object.entries(probe.counts).map(([name, value]) => [
              name,
              value - (before[name] ?? 0),
            ]),
          ),
          derivedMs: Object.fromEntries(
            Object.entries(probe.derivedMs).map(([name, value]) => [
              name,
              value - (derivedBefore[name] ?? 0),
            ]),
          ),
          mountedRows: Math.max(peakRows, rows()),
          longTasks: observer
            ? {
                count: tasks.length,
                totalMs: tasks.reduce((sum, ms) => sum + ms, 0),
                maxMs: Math.max(0, ...tasks),
              }
            : null,
          frameIntervals: {
            count: gaps.length,
            maxMs: Math.max(0, ...gaps),
            over34Ms: gaps.filter((ms) => ms > 34).length,
          },
        };
      } finally {
        running = false;
        cancelAnimationFrame(frame);
        observer?.disconnect();
      }
    },
    { action, total },
  );
}
