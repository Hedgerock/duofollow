import { useCallback } from 'react';

import { ComparisonSkeleton } from '@duofollow/src/following/ComparisonSkeleton';
import { FOLLOWING_ROW_HEIGHT } from '@duofollow/src/following/useFollowingViewport';
import { ComparisonHero } from '@duofollow/src/following/workspace/ComparisonHero';
import { ComparisonStats } from '@duofollow/src/following/workspace/ComparisonStats';
import { ConnectionNotice } from '@duofollow/src/following/workspace/ConnectionNotice';
import { FollowingPanel } from '@duofollow/src/following/workspace/FollowingPanel';
import { WorkspaceDialogs } from '@duofollow/src/following/workspace/WorkspaceDialogs';
import { WorkspaceHeader } from '@duofollow/src/following/workspace/WorkspaceHeader';
import { WorkspaceNotifications } from '@duofollow/src/notifications';
import { SiteContent } from '@duofollow/src/SiteLayout';
import { fontSizes } from '@duofollow/src/useAppearance';
import { useSite, useWorkspaceState } from '@duofollow/src/useSite';

import type { WorkspaceState } from '@duofollow/src/following/useWorkspace';
import type { SitePreferences } from '@duofollow/src/useSite';

export default function App() {
  return <Workspace site={useSite()} workspace={useWorkspaceState()} />;
}

/** Composes presentation sections; the shared layout retains workflow and request ownership. */
export function Workspace({
  site,
  workspace,
}: {
  site: SitePreferences;
  workspace: WorkspaceState;
}) {
  const { appearance, locale, messages } = site;
  const rowHeight = Math.ceil(FOLLOWING_ROW_HEIGHT * fontSizes[appearance.fontSize]);
  const {
    status,
    revision,
    refreshConnection,
    dismissedRevision,
    setDismissedRevision,
    isReady,
    issue,
    clearNotifications,
    accountUsername,
    connectedAccount,
    setAccountUsername,
    compareFollowing,
    isLoading,
    comparison,
    followingList,
    consentRequired,
    confirmation,
    askToUnfollow,
    cancelUnfollow,
    confirmUnfollow,
    finishUnfollow,
    unfollowingId,
    removingId,
  } = workspace;
  const showConnectionHelp = useCallback(() => setDismissedRevision(null), [setDismissedRevision]);
  const closeConnectionHelp = useCallback(
    () => setDismissedRevision(revision),
    [setDismissedRevision, revision],
  );
  return (
    <>
      <WorkspaceHeader
        site={site}
        accountUsername={comparison?.accountUsername}
        accountPicture={comparison?.accountPicture}
        isReady={isReady}
        status={status}
        clearNotifications={clearNotifications}
      />
      <SiteContent label={messages.heading}>
        {!isReady && (
          <ConnectionNotice issue={issue} onShowHelp={showConnectionHelp} messages={messages} />
        )}
        <main className="comparison-page" inert={!isReady}>
          <ComparisonHero
            messages={messages}
            connectedAccount={connectedAccount}
            isReady={isReady}
            busy={unfollowingId !== null}
            isLoading={isLoading}
            compareFollowing={compareFollowing}
            refreshConnection={refreshConnection}
            accountUsername={accountUsername}
            setAccountUsername={setAccountUsername}
          />
          <div className="comparison-results" aria-busy={isLoading}>
            {(comparison || isLoading) && (
              <ComparisonStats
                comparison={comparison}
                isLoading={isLoading}
                hasFullView={followingList.hasFullView}
                locale={locale}
                messages={messages}
              />
            )}
            {isLoading && <ComparisonSkeleton rowHeight={rowHeight} />}
            <div
              className="comparison-content"
              aria-hidden={isLoading || undefined}
              inert={isLoading}
            >
              {comparison && (followingList.hasFullView || followingList.canShowNonMutual) && (
                <FollowingPanel
                  followingList={followingList}
                  accountUsername={comparison.accountUsername}
                  checkedFollowing={comparison.checkedFollowing}
                  totalFollowing={comparison.totalFollowing}
                  locale={locale}
                  messages={messages}
                  rowHeight={rowHeight}
                  unfollowingId={unfollowingId}
                  removingId={removingId}
                  askToUnfollow={askToUnfollow}
                  finishUnfollow={finishUnfollow}
                />
              )}
            </div>
          </div>
        </main>
      </SiteContent>
      <WorkspaceDialogs
        site={site}
        consentRequired={consentRequired}
        confirmation={confirmation}
        cancelUnfollow={cancelUnfollow}
        confirmUnfollow={confirmUnfollow}
        issue={issue}
        open={dismissedRevision !== revision}
        onClose={closeConnectionHelp}
        refreshConnection={refreshConnection}
        clearNotifications={clearNotifications}
      />
      <WorkspaceNotifications messages={messages.notifications} />
    </>
  );
}
