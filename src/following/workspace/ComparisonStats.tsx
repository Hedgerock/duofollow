import { memo } from 'react';

import { CoverageDetails } from '@duofollow/src/following/CoverageDetails';

import type { FollowingComparison } from '@duofollow/extension/src/dto/DuolingoFollowingDto';
import type { Locale } from '@duofollow/extension/src/locales';
import type { Messages } from '@duofollow/src/i18n/messages';

/** Shows counts and coverage from the comparison, independently of filters and dialog state. */
export const ComparisonStats = memo(function ComparisonStats({
  messages,
  locale,
  comparison,
  isLoading,
  hasFullView,
}: {
  messages: Messages;
  locale: Locale;
  comparison: FollowingComparison | null;
  isLoading: boolean;
  hasFullView: boolean;
}) {
  const formatNumber = new Intl.NumberFormat(locale).format;
  const followingCoverage = comparison?.coverage?.following;
  const followersCoverage = comparison?.coverage?.followers;
  return (
    <section
      className={isLoading ? 'stats stats-loading' : 'stats comparison-reveal'}
      aria-label={messages.resultsLabel}
      aria-hidden={isLoading || undefined}
      inert={isLoading}
    >
      <article>
        <span>{messages.checked}</span>
        <strong>{formatNumber(comparison?.checkedFollowing ?? 0)}</strong>
        <CoverageDetails
          key={followingCoverage}
          status={followingCoverage}
          label={messages.checked}
          total={messages.ofTotal(formatNumber(comparison?.totalFollowing ?? 0))}
          messages={messages}
        />
      </article>
      <article>
        <span>{messages.followersChecked}</span>
        <strong>{formatNumber(comparison?.checkedFollowers ?? 0)}</strong>
        <CoverageDetails
          key={followersCoverage}
          status={followersCoverage}
          label={messages.followersChecked}
          total={messages.ofTotal(formatNumber(comparison?.totalFollowers ?? 0))}
          messages={messages}
        />
      </article>
      <article>
        <span>{messages.mutual}</span>
        <strong>{formatNumber(comparison?.mutualUsers ?? 0)}</strong>
        <small>
          {comparison?.nonMutualUsers === null ? messages.confirmed : messages.amongChecked}
        </small>
      </article>
      <article className="accent">
        <span>{messages.nonMutual}</span>
        <strong>
          {comparison?.nonMutualUsers === null
            ? '—'
            : formatNumber(comparison?.nonMutualUsers ?? 0)}
        </strong>
        <small>
          {comparison?.nonMutualUsers === null ? messages.incomplete : messages.amongChecked}
        </small>
      </article>
      {comparison && !hasFullView && comparison.nonMutualUsers === null && (
        <p className="comparison-coverage-note">{messages.incompleteFollowersNote}</p>
      )}
      {comparison && !hasFullView && (
        <p className="comparison-coverage-note following-upgrade-note">
          {messages.updateConnectorForViews}
        </p>
      )}
    </section>
  );
});
