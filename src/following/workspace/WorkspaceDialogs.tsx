import { memo } from 'react';

import { privacyPath } from '@duofollow/extension/src/locales';
import { ConnectionDialog } from '@duofollow/src/ConnectionDialog';
import { LanguageSelect } from '@duofollow/src/SiteLayout';
import { UnfollowDialog } from '@duofollow/src/UnfollowDialog';

import type { WorkspaceState } from '@duofollow/src/following/useWorkspace';
import type { SitePreferences } from '@duofollow/src/useSite';

/** Keeps dialog instances mounted while the layout owns confirmation and connection revisions. */
export const WorkspaceDialogs = memo(function WorkspaceDialogs({
  site,
  consentRequired,
  confirmation,
  cancelUnfollow,
  confirmUnfollow,
  issue,
  open,
  onClose,
  refreshConnection,
  clearNotifications,
}: Pick<
  WorkspaceState,
  | 'consentRequired'
  | 'confirmation'
  | 'cancelUnfollow'
  | 'confirmUnfollow'
  | 'issue'
  | 'refreshConnection'
  | 'clearNotifications'
> & { site: SitePreferences; open: boolean; onClose: () => void }) {
  const { messages, locale } = site;
  const privacyHref = '/' + privacyPath(locale);
  const languageControl = <LanguageSelect site={site} onChange={clearNotifications} />;
  return (
    <>
      <UnfollowDialog
        confirmation={consentRequired ? null : confirmation}
        onCancel={cancelUnfollow}
        onConfirm={() => void confirmUnfollow()}
        messages={messages}
      />
      {issue && (
        <ConnectionDialog
          issue={issue}
          open={open}
          onClose={onClose}
          onRetry={refreshConnection}
          messages={messages}
          privacyHref={privacyHref}
          languageControl={languageControl}
        />
      )}
    </>
  );
});
