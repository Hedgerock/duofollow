import { memo } from 'react';

import { RelationshipLegend } from '@duofollow/src/following/RelationshipLegend';
import { Tooltip } from '@duofollow/src/Tooltip';

import type {
  FollowingListState,
  FollowingSortOrder,
  FollowingView,
} from '@duofollow/src/following/useFollowingComparison';
import type { Messages } from '@duofollow/src/i18n/messages';
const followingViews: FollowingView[] = ['all', 'mutual', 'non-mutual'];

/** Shows view, search and sort controls without depending on unfollow or highlight timers. */
export const FollowingControls = memo(function FollowingControls({
  hasFullView,
  canShowNonMutual,
  activeView,
  total,
  query,
  sort,
  setView,
  setQuery,
  setSort,
  checkedFollowing,
  messages,
}: Pick<
  FollowingListState,
  | 'hasFullView'
  | 'canShowNonMutual'
  | 'activeView'
  | 'total'
  | 'query'
  | 'sort'
  | 'setView'
  | 'setQuery'
  | 'setSort'
> & { checkedFollowing: number; messages: Messages }) {
  return (
    <>
      {hasFullView && (
        <div className="following-list-controls">
          <div
            className="following-views"
            role="group"
            aria-label={messages.followingViewLabel}
            aria-describedby={!canShowNonMutual ? 'following-filter-note' : undefined}
          >
            {followingViews.map((view) => (
              <button
                key={view}
                type="button"
                className="secondary-button"
                aria-pressed={activeView === view}
                disabled={view === 'non-mutual' && !canShowNonMutual}
                onClick={() => setView(view)}
              >
                {messages.followingViews[view]}
              </button>
            ))}
          </div>
          {!canShowNonMutual && (
            <p id="following-filter-note" className="following-filter-note">
              {messages.incompleteFollowersNote}
            </p>
          )}
          <RelationshipLegend
            relationships={['mutual', canShowNonMutual ? 'non-mutual' : 'unknown']}
            messages={messages}
            visible={activeView === 'all'}
          />
        </div>
      )}
      {(total > 0 || (hasFullView && checkedFollowing > 0)) && (
        <div className="toolbar following-toolbar">
          <input
            type="search"
            aria-label={messages.searchLabel}
            placeholder={messages.searchPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="following-sort-control" data-custom-order={sort !== 'received'}>
            <Tooltip label={messages.sortLabel}>
              <select
                className="following-sort"
                aria-label={messages.sortLabel}
                value={sort}
                onChange={(event) => setSort(event.currentTarget.value as FollowingSortOrder)}
              >
                <option value="received">{messages.sortReceived}</option>
                <option value="name-asc">{messages.sortNameAsc}</option>
                <option value="name-desc">{messages.sortNameDesc}</option>
              </select>
            </Tooltip>
            <svg
              className="following-sort-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 6h11M4 12h8M4 18h5m10-12v12m-3-3 3 3 3-3" />
            </svg>
          </div>
        </div>
      )}
    </>
  );
});
