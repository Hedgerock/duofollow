import { memo } from 'react';
import { Link } from 'react-router';

import { getDuolingoProfileUrl } from '@duofollow/src/following/profiles';
import { ProfileAvatar } from '@duofollow/src/ProfileAvatar';
import { LanguageSelect, SiteHeader } from '@duofollow/src/SiteLayout';
import { Tooltip } from '@duofollow/src/Tooltip';

import type { WorkspaceState } from '@duofollow/src/following/useWorkspace';
import type { SitePreferences } from '@duofollow/src/useSite';

/** Shows the result profile and site controls without subscribing to list or operation state. */
export const WorkspaceHeader = memo(function WorkspaceHeader({
  site,
  accountUsername,
  accountPicture,
  isReady,
  status,
  clearNotifications,
}: {
  site: SitePreferences;
  accountUsername?: string;
  accountPicture?: string | null;
  isReady: boolean;
  status: WorkspaceState['status'];
  clearNotifications: () => void;
}) {
  const { messages } = site;
  const canManageAccess =
    status !== 'checking' &&
    status !== 'consent-required' &&
    status !== 'connector-unavailable' &&
    status !== 'connector-outdated';
  const languageControl = <LanguageSelect site={site} onChange={clearNotifications} />;
  return (
    <SiteHeader
      site={site}
      languageControl={languageControl}
      profile={
        accountUsername !== undefined && (
          <Tooltip label={`@${accountUsername}`}>
            <a
              className="topbar-profile"
              href={getDuolingoProfileUrl(accountUsername)}
              target="_blank"
              rel="noopener noreferrer"
              inert={!isReady}
              aria-label={messages.resultProfile(accountUsername)}
            >
              <ProfileAvatar name={accountUsername} picture={accountPicture} />
              <div className="topbar-profile-text">
                <small>{messages.resultFor}</small>
                <strong>@{accountUsername}</strong>
              </div>
              <span className="topbar-profile-arrow" aria-hidden="true">
                ↗
              </span>
            </a>
          </Tooltip>
        )
      }
    >
      {canManageAccess && (
        <Tooltip label={messages.manageAccess}>
          <Link
            to="/access/"
            className="theme-toggle site-control-link"
            aria-label={messages.manageAccess}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
            </svg>
          </Link>
        </Tooltip>
      )}
    </SiteHeader>
  );
});
