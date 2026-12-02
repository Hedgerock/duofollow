import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import process from 'node:process';

export const sourceFingerprintVersion = 2;
const folders = ['src', 'extension/src', 'public', 'privacy', 'access', 'settings'];
const toolingFolders = ['scripts', 'e2e'];
const generatedDirectories = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-performance',
  'test-results',
  'playwright-report',
]);
const textExtensions = new Set([
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.css',
  '.html',
  '.htm',
  '.svg',
  '.md',
  '.txt',
]);
const inputs = [
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'index.html',
];

function sourceFiles(root: string, directory: string, tooling = false): string[] {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    if (/^\.env(?:\.|$)/i.test(entry.name)) return [];
    const name = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (generatedDirectories.has(entry.name) || (tooling && entry.name === 'snapshots'))
        return [];
      return sourceFiles(root, name, tooling);
    }
    return tooling && !/\.(?:[cm]?[jt]sx?|json)$/.test(name) ? [] : [name];
  });
}

/** Hashes browser sources/assets and test inputs; mounted snapshots and private env files stay outside the build identity. */
export function sourceFingerprint(root: string) {
  const hash = createHash('sha256');
  hash.update(`duofollow-performance-inputs-v${sourceFingerprintVersion}\0`);
  const configs = readdirSync(root).filter((name) => /^playwright.*\.config\.ts$/.test(name));
  const names = [
    ...inputs,
    ...configs,
    ...folders.flatMap((folder) => sourceFiles(root, folder)),
    ...toolingFolders.flatMap((folder) => sourceFiles(root, folder, true)),
  ]
    .map((name) => name.replaceAll('\\', '/'))
    .sort();
  for (const name of names) {
    hash.update(relative(root, join(root, name)).replaceAll('\\', '/'));
    hash.update('\0');
    const bytes = readFileSync(join(root, name));
    hash.update(
      textExtensions.has(extname(name).toLowerCase())
        ? bytes.toString('utf8').replaceAll('\r\n', '\n')
        : bytes,
    );
    hash.update('\0');
  }
  return hash.digest('hex');
}

export function buildIdentity(root: string) {
  const git = (...args: string[]) => {
    try {
      return execFileSync('git', args, {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch {
      return null;
    }
  };
  const status = git('--no-optional-locks', 'status', '--porcelain', '--untracked-files=normal');
  const repositoryCommit = git('rev-parse', 'HEAD');
  const providedCommit = process.env.DUOFOLLOW_PERF_SOURCE_COMMIT?.trim() || null;
  if (providedCommit && !/^[a-f0-9]{40}$/.test(providedCommit))
    throw new Error('DUOFOLLOW_PERF_SOURCE_COMMIT must be a full Git SHA');
  const version = (name: string): string =>
    JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')).version;
  return {
    schemaVersion: 1,
    instrumentation: 'function-calls-and-derived-work-v1',
    buildMode: 'performance',
    reactRuntime: 'production; no React Profiler timings',
    commit: repositoryCommit ?? providedCommit,
    commitSource: repositoryCommit
      ? 'git'
      : providedCommit
        ? 'build argument; working tree not verified'
        : 'unavailable',
    dirty: status === null ? null : status.length > 0,
    sourceFingerprint: sourceFingerprint(root),
    sourceFingerprintVersion,
    node: process.version,
    react: version('react'),
    playwright: version('playwright'),
  };
}
