import { memo } from 'react';

import { FollowingCount } from '@duofollow/src/following/FollowingCount';
import { FollowingControls } from '@duofollow/src/following/workspace/FollowingControls';
import { VirtualFollowingList } from '@duofollow/src/VirtualFollowingList';

import type { Locale } from '@duofollow/extension/src/locales';
import type { FollowingListState } from '@duofollow/src/following/useFollowingComparison';
import type { WorkspaceState } from '@duofollow/src/following/useWorkspace';
import type { Messages } from '@duofollow/src/i18n/messages';

/** Composes the list heading, controls and virtual list while preserving its account key. */
export const FollowingPanel = memo(function FollowingPanel({
  followingList,
  accountUsername,
  checkedFollowing,
  totalFollowing,
  locale,
  messages,
  rowHeight,
  unfollowingId,
  removingId,
  askToUnfollow,
  finishUnfollow,
}: Pick<WorkspaceState, 'unfollowingId' | 'removingId' | 'askToUnfollow' | 'finishUnfollow'> & {
  followingList: FollowingListState;
  accountUsername: string;
  checkedFollowing: number;
  totalFollowing: number;
  locale: Locale;
  messages: Messages;
  rowHeight: number;
}) {
  const {
    activeView,
    hasFullView,
    canShowNonMutual,
    total,
    query,
    sort,
    searchTerm,
    highlighting,
    users,
  } = followingList;
  const formatNumber = new Intl.NumberFormat(locale).format;
  const formattedTotal = formatNumber(total);
  const listTitle = messages.followingViews[activeView];
  return (
    <section
      className="panel live-following comparison-reveal"
      aria-labelledby="following-list-title"
    >
      <div className="panel-heading">
        <div>
          <h2 id="following-list-title">{listTitle}</h2>
          <p>
            {messages.checkedCount(formatNumber(checkedFollowing), formatNumber(totalFollowing))}
          </p>
        </div>
        <FollowingCount
          displayed={searchTerm ? formatNumber(users.length) : formattedTotal}
          total={formattedTotal}
          ofTotal={messages.ofTotal(formattedTotal)}
          searching={!!searchTerm}
        />
      </div>

      <FollowingControls
        hasFullView={hasFullView}
        canShowNonMutual={canShowNonMutual}
        activeView={activeView}
        total={total}
        query={query}
        sort={sort}
        setView={followingList.setView}
        setQuery={followingList.setQuery}
        setSort={followingList.setSort}
        checkedFollowing={checkedFollowing}
        messages={messages}
      />
      <VirtualFollowingList
        key={accountUsername}
        users={users}
        highlightTerm={searchTerm}
        highlighting={highlighting}
        rowHeight={rowHeight}
        viewKey={`${activeView}:${sort}:${sort === 'received' ? '' : locale}:${searchTerm}`}
        label={listTitle}
        showRelationships={activeView === 'all'}
        unfollowingId={unfollowingId}
        removingId={removingId}
        onUnfollow={askToUnfollow}
        onRemovalComplete={finishUnfollow}
        emptyMessage={
          searchTerm && total > 0 ? messages.noMatches : messages.followingEmpty[activeView]
        }
        messages={messages}
      />
    </section>
  );
});
