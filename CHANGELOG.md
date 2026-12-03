# Changelog

## Unreleased

- Split Workspace into memoized presentation sections for the header, account, statistics, list controls, list panel, connection notice and dialogs. Settings, list models and callbacks retain stable identities until their inputs change; requests and confirmations keep their persistent layout owner.
- Expanded the real-React render project to 18 checks. Added section isolation during filtering and dialog cancellation, plus language and theme invalidation checks. Existing DOM structure, styles, virtual list keys and interaction rules are preserved; before/after measurements use the same host and corpus.

- Isolated the notification queue in a local React provider with separate stable-action and visible-queue contexts. Queue updates no longer call the shared layout coordinator, Workspace, header or Settings page. Existing queue limits, grouped replacement, lifetimes, pause behavior and reset rules are preserved.
- Expanded the diagnostic render project with real-provider FIFO, timers, hover/focus pauses, navigation and account resets. Recorded a same-host before/after comparison.

- Fixed performance build identity to include styles, HTML and static assets, including binary font data. Fingerprint scheme 2 excludes mounted snapshots and private environment files and rejects older prebuilt manifests. Historical baseline samples retain their original fingerprint scheme.

- Added a dedicated production-React performance build, eight render regression checks and a one-worker baseline collector for 1,000 and 10,000 synthetic profiles. Reports separate warmup from five measured runs and record source identity, environment, browser-side latency, derived work, rAF intervals and post-GC resources. The short render project runs in Chromium CI; full timing runs and device acceptance remain separate.
- Release builds keep the diagnostic hooks disabled. Docker preserves separate resource reports for the normal and diagnostic test containers.
- Recorded two CPU-1 baseline sessions on a Windows host with synthetic initials-only profiles. The report preserves raw samples, observed resource deltas and provisional comparison budgets; other devices, avatar workloads and CPU profiles require separate acceptance.

- GitHub Pages now requires successful quality and Chromium/Linux, Edge/Windows, and Firefox/Linux checks from the same commit. Reusable workflows preserve PR and manual checks; only the publishing job receives Pages and OIDC write permissions. Contract tests cover blocking results, concurrency, branch restrictions, and artifact selection on retries. Remote acceptance remains pending a new GitHub Actions run.

- Documented a performance-first continuation plan. Baseline infrastructure, real-React checks, notification isolation and Workspace sections are implemented; broader device and avatar workloads retain separate acceptance.

- GitHub Pages builds produce an artifact name scoped to the run and build attempt. Deployment consumes the successful build's output, including when only deployment is retried.

- The maintainer reported successful manual checks in Firefox 161.0 on Windows 11 on November 26, 2026, including connection, comparison, privacy-page return, native select cancellation/selection, and keyboard-only tooltip behavior. No defects were observed in that run.

- Separated native select key checks from popup lifecycle checks. Firefox reports three explicit Playwright native-input exclusions; real popup blur/refocus checks and a manual Escape/Enter checklist cover the remaining boundary.

- Fixed select tooltip restoration across native popup blur and delayed window focus. Firefox UI tests preserve native picker checks and attach focus diagnostics on failure.

- Fixed cross-browser modal exit transitions and tooltip keyboard/picker tests. The Firefox installation test waits for process shutdown before removing its owned profile.

- Added a separate Firefox build, native browser adapter and content-script bridge bound to the document.
- Added pinned web-ext tooling, Firefox CI, adapter contracts and an isolated installation test.
- Added Firefox setup instructions in English, Russian and Ukrainian. Extended compatibility checks, AMO signing and distribution remain release requirements.

### Added

- Settings can turn website tooltips off and on. The choice is saved with appearance preferences and supports English, Russian, and Ukrainian.

- Desktop Microsoft Edge uses the same extension build, an optional separate extension ID, browser-specific connection instructions, and a Windows UI integration job. The maintainer reported successful automated and manual checks.

- DuoFollow detects the signed-in Duolingo account after access is granted and starts a comparison. The connected account card shows a skeleton during comparison. It provides a refresh action, and manual entry remains available if profile detection fails.
- The extension settings and confirmation window support a saved choice of English, Russian, or Ukrainian.
- Search briefly highlights the matching characters in a profile name or username. The results area keeps its height while filtering.

- Quick unfollow lets the website dialog confirm a single unfollow. The standard flow asks for additional confirmation in the extension.

- Comparison results show how many follows and followers were checked.
- Switch between all received, mutual, and non-mutual follows. The all-received view highlights mutual follows and labels unconfirmed profiles when the followers list is incomplete.
- Follows can be sorted by name in either direction or shown in the order received.
- Browser integration tests and screenshot comparisons can run in Docker Compose.
- Pull requests run Vitest, ESLint, Prettier, browser integration tests, and Linux screenshot checks.
- The home page provides Open Graph metadata and a 1200 × 630 image for link previews.
- Settings let visitors change text size and typeface and distinguish follow statuses by solid, dashed, and dotted markers.
- A Chromium load test tracks retained JS heap, DOM nodes, and event listeners on a virtual list of 10,000 profiles.

### Changed

- The extension uses an isolated core and one browser adapter for Chrome and Edge. The website protocol client accepts an injected transport; timeouts cancel waiting without retrying an unfollow write.

- Docker browser tests reuse cached dependency and build layers, run isolated integration cases with two workers, and record container resource usage. Visual and load checks retain a one-worker limit.

- Follow status markers use a normal cursor when tooltips are disabled and restore the help cursor when enabled. Tooltips remain enabled by default for new visitors.

- Tooltips return after a native sort menu closes, hand ownership between elements without overlapping fade animations, and let the pointer pass through every hint.

- The comparison list fits the available content area and removes excess space at the end of the main scroll. Header controls and profile text use keyboard-accessible tooltips. The home link reacts to hover and focus and respects reduced motion.

- DuoFollow rejects inconsistent comparison data and keeps the previous result when a refresh returns an invalid reply.

- Unfollows require final confirmation in the Connector window. After a lost response, the Connector checks the follow again using a read-only request and keeps the profile in the list when the outcome remains unknown.

- The **Partial** label opens and closes its explanation without resizing neighboring cards.

- Browser tabs share Duolingo session checks. After HTTP 429, the extension pauses new session checks, comparisons, and unfollow requests until the shared retry deadline.
- The site loads avatars from approved hosts and shows initials for other URLs.

- The header and footer stay in place while the main content scrolls. The scrollbar follows the site theme.
- Small screens place the sort control beside search and explain an unavailable non-mutual filter next to the view buttons.
- The list header highlights the selected view’s count and shows matches out of that total during search.
- Relationship markers now show a tooltip from the pointer or keyboard and keep profile rows free of status text.
- The page keeps a minimum width of 320 CSS px. Dialogs and notifications fit the visible viewport.
- The developer guide links to separate pages for the Connector, comparison, release checks, and roadmap.

### Fixed

- Profile text tooltips appear only when the name or username is visually truncated.

- The unfollow tooltip appears beside its button and does not intercept the pointer or cover the next row’s action.

- Returning to comparison from a directly opened privacy page restores the Connector connection.

- A malformed comparison reply shows an error and preserves the previous results.

- Connector messages distinguish expired sessions, rate limits, timeouts, and unexpected replies.

- Profile names and usernames use separate text directions. Search matches canonically equivalent Unicode names.
- Long usernames, translated list headings, and Connector buttons fit at 125% text size.
- Returning from the privacy policy or access page rechecks a failed Connector status before showing a warning.
