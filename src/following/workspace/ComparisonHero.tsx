import { memo } from 'react';

import {
  AccountLookupFallback,
  ConnectedAccountCard,
} from '@duofollow/src/following/ConnectedAccountCard';

import type { WorkspaceState } from '@duofollow/src/following/useWorkspace';
import type { Messages } from '@duofollow/src/i18n/messages';

/** Shows the connected account or manual form; the layout owns comparison and busy state. */
export const ComparisonHero = memo(function ComparisonHero({
  messages,
  connectedAccount,
  isReady,
  busy,
  isLoading,
  compareFollowing,
  refreshConnection,
  accountUsername,
  setAccountUsername,
}: Pick<
  WorkspaceState,
  | 'connectedAccount'
  | 'isReady'
  | 'isLoading'
  | 'compareFollowing'
  | 'refreshConnection'
  | 'accountUsername'
  | 'setAccountUsername'
> & { messages: Messages; busy: boolean }) {
  return (
    <section className="hero">
      <div className="hero-copy">
        <h1>{messages.heading}</h1>
        <p>{messages.intro}</p>
      </div>

      {connectedAccount ? (
        <ConnectedAccountCard
          account={connectedAccount}
          disabled={!isReady || busy}
          isLoading={isLoading}
          messages={messages}
          onCompare={compareFollowing}
        />
      ) : (
        <form
          className="comparison-form"
          onSubmit={(event) => {
            event.preventDefault();
            compareFollowing();
          }}
        >
          {connectedAccount === null && (
            <AccountLookupFallback onRetry={refreshConnection} messages={messages} />
          )}
          <label htmlFor="duolingo-username">{messages.accountLabel}</label>
          <input
            id="duolingo-username"
            type="text"
            placeholder={messages.username}
            autoCapitalize="none"
            spellCheck={false}
            required
            value={accountUsername}
            disabled={!isReady || isLoading}
            onChange={(event) => setAccountUsername(event.target.value)}
          />
          <button
            type="submit"
            className="primary-button"
            disabled={!isReady || !accountUsername.trim() || isLoading || busy}
          >
            {isLoading ? messages.comparing : messages.compare}
          </button>
        </form>
      )}
    </section>
  );
});
