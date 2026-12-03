import { memo } from 'react';

import type { WorkspaceState } from '@duofollow/src/following/useWorkspace';
import type { Messages } from '@duofollow/src/i18n/messages';

/** Shows connection status and requests the existing help dialog without owning its revision. */
export const ConnectionNotice = memo(function ConnectionNotice({
  issue,
  onShowHelp,
  messages,
}: {
  issue: WorkspaceState['issue'];
  onShowHelp: () => void;
  messages: Messages;
}) {
  return (
    <div className="connection-notice">
      <p role="status">
        {issue ? messages.connection.issues[issue].title : messages.connection.checking}
      </p>
      {issue && (
        <button type="button" className="secondary-button" onClick={onShowHelp}>
          {messages.connection.help}
        </button>
      )}
    </div>
  );
});
