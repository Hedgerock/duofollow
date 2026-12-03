import { buildIdentity } from './performance-identity';
import ts from 'typescript';

import type { Plugin } from 'vite';

const targets: Record<string, string[]> = {
  'src/App.tsx': ['App', 'Workspace'],
  'src/following/workspace/WorkspaceHeader.tsx': ['WorkspaceHeader'],
  'src/following/workspace/ComparisonHero.tsx': ['ComparisonHero'],
  'src/following/workspace/ComparisonStats.tsx': ['ComparisonStats'],
  'src/following/workspace/FollowingPanel.tsx': ['FollowingPanel'],
  'src/following/workspace/FollowingControls.tsx': ['FollowingControls'],
  'src/following/workspace/WorkspaceDialogs.tsx': ['WorkspaceDialogs'],
  'src/following/workspace/ConnectionNotice.tsx': ['ConnectionNotice'],
  'src/SiteLayout.tsx': ['SiteLayout', 'SiteLayoutContent', 'SiteHeader'],
  'src/VirtualFollowingList.tsx': ['VirtualFollowingList', 'FollowingRow'],
  'src/notifications.tsx': [
    'NotificationProvider',
    'WorkspaceNotifications',
    'Toast',
    'NotificationViewport',
  ],
  'src/pages/SettingsPage.tsx': ['SettingsPage'],
};
export const performanceLabels = [
  ...Object.values(targets).flat(),
  'derive:viewUsers',
  'derive:orderedUsers',
  'derive:visibleFollowing',
  'notifications:controls',
];
const key = '__duofollowPerformance';
const probe = `Reflect.get(globalThis,${JSON.stringify(key)})`;
const hit = (name: string) => `;${probe}?.hit(${JSON.stringify(name)});`;

/** Inserts counters around existing bodies without replacing React, memo or hooks. */
export function instrumentSource(code: string, name: string) {
  if (!(name in targets) && name !== 'src/following/useFollowingComparison.ts') return null;
  const tree = ts.createSourceFile(
    name,
    code,
    ts.ScriptTarget.Latest,
    true,
    name.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const edits: { position: number; text: string }[] = [],
    labels: string[] = [];
  const add = (label: string, position: number, text = hit(label)) => {
    if (labels.includes(label)) throw new Error(`Duplicate performance target: ${label}`);
    labels.push(label);
    edits.push({ position, text });
  };
  function visit(node: ts.Node) {
    if (
      (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) &&
      node.name &&
      node.body
    ) {
      if (targets[name]?.includes(node.name.text))
        add(node.name.text, node.body.getStart(tree) + 1);
      if (name === 'src/notifications.tsx' && node.name.text === 'useNotifications') {
        const result = node.body.statements.find(ts.isReturnStatement);
        if (!result) throw new Error('Missing notification controls return');
        add(
          'notifications:controls',
          result.getStart(tree),
          `;{const probe=${probe};if(probe)probe.notifications={notify,clear};}`,
        );
      }
    }
    if (
      name === 'src/following/useFollowingComparison.ts' &&
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      ['viewUsers', 'orderedUsers', 'visibleFollowing'].includes(node.name.text)
    ) {
      const call = node.initializer;
      if (!call || !ts.isCallExpression(call) || call.expression.getText(tree) !== 'useMemo')
        throw new Error('Performance target is no longer a useMemo callback');
      const callback = call.arguments[0];
      if (!callback || !ts.isArrowFunction(callback) || !ts.isBlock(callback.body))
        throw new Error('Performance callback requires a block body');
      const label = `derive:${node.name.text}`;
      add(
        label,
        callback.body.getStart(tree) + 1,
        `${hit(label)}const __duoStarted=performance.now();try{`,
      );
      edits.push({
        position: callback.body.end - 1,
        text: `}finally{${probe}?.derived(${JSON.stringify(label)},performance.now()-__duoStarted);}`,
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  for (const edit of edits.sort((a, b) => b.position - a.position))
    code = code.slice(0, edit.position) + edit.text + code.slice(edit.position);
  return { code, labels };
}

/** A build-only probe; ordinary development and release bundles contain no diagnostic hook. */
export function performanceInstrumentation(): Plugin {
  let root = '',
    enabled = false,
    extensionConfigured = false;
  const seen = new Set<string>();
  return {
    name: 'duofollow-performance-probe',
    enforce: 'pre',
    apply: 'build',
    configResolved(config) {
      root = config.root.replaceAll('\\', '/');
      enabled = config.mode === 'performance';
      extensionConfigured = /^[a-p]{32}$/.test(config.env?.VITE_DUOFOLLOW_EXTENSION_ID ?? '');
    },
    buildStart() {
      seen.clear();
    },
    transform(code, id) {
      if (!enabled) return;
      const pathname = id.replaceAll('\\', '/').split('?')[0];
      if (!pathname.startsWith(root + '/')) return;
      const result = instrumentSource(code, pathname.slice(root.length + 1));
      if (!result) return;
      for (const label of result.labels) seen.add(label);
      return { code: result.code, map: null };
    },
    generateBundle() {
      if (!enabled) return;
      const missing = performanceLabels.filter((label) => !seen.has(label));
      if (missing.length) this.error(`Missing performance targets: ${missing.join(', ')}`);
      this.emitFile({
        type: 'asset',
        fileName: 'performance-build.json',
        source: JSON.stringify(
          { ...buildIdentity(root), extensionConfigured, labels: performanceLabels },
          null,
          2,
        ),
      });
    },
  };
}
