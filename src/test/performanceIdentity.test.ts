import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { sourceFingerprint } from '@duofollow/scripts/performance-identity';

const temporaryRoot = resolve(tmpdir());
const prefix = 'duofollow-performance-identity-';
const created: string[] = [];

function write(root: string, name: string, value: string | Uint8Array) {
  const file = join(root, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, value);
}

function fixture() {
  const root = mkdtempSync(join(temporaryRoot, prefix));
  created.push(root);
  for (const name of [
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'vite.config.ts',
    'playwright.config.ts',
    'playwright.performance.config.ts',
    'index.html',
    'src/main.tsx',
    'extension/src/example.ts',
    'scripts/example.ts',
    'e2e/example.ts',
    'public/duofollow.svg',
    'privacy/index.html',
    'privacy/privacy.css',
    'access/index.html',
    'settings/index.html',
  ])
    write(root, name, 'fixture\n');
  write(root, 'src/style.css', 'body {\n  font-size: 16px;\n}\n');
  write(root, 'public/fonts/example.woff2', new Uint8Array([119, 79, 70, 50, 0, 13, 10, 255]));
  return root;
}

afterEach(() => {
  for (const directory of created.splice(0)) {
    const target = resolve(directory);
    if (dirname(target) !== temporaryRoot || !basename(target).startsWith(prefix))
      throw new Error('Refusing cleanup outside the owned temporary fixture');
    rmSync(target, { recursive: true, force: true });
  }
});

describe('performance build input identity', () => {
  it('does not depend on the absolute checkout path', () => {
    expect(sourceFingerprint(fixture())).toBe(sourceFingerprint(fixture()));
  });
  it.each([
    'src/style.css',
    'index.html',
    'privacy/privacy.css',
    'privacy/index.html',
    'public/duofollow.svg',
    'playwright.config.ts',
  ])('invalidates a stale build after changing %s', (name) => {
    const root = fixture(),
      before = sourceFingerprint(root);
    write(root, name, 'changed fixture\n');
    expect(sourceFingerprint(root)).not.toBe(before);
  });

  it('hashes binary asset bytes without normalizing their CRLF sequences', () => {
    const root = fixture(),
      before = sourceFingerprint(root);
    write(root, 'public/fonts/example.woff2', new Uint8Array([119, 79, 70, 50, 0, 10, 255]));
    expect(sourceFingerprint(root)).not.toBe(before);
  });

  it('normalizes text line endings across host and Docker environments', () => {
    const root = fixture(),
      before = sourceFingerprint(root);
    write(root, 'src/style.css', 'body {\r\n  font-size: 16px;\r\n}\r\n');
    expect(sourceFingerprint(root)).toBe(before);
  });

  it('does not depend on mounted snapshots, generated results or private environment files', () => {
    const root = fixture(),
      before = sourceFingerprint(root);
    for (const name of [
      '.env.local',
      'src/.env.private',
      'e2e/snapshots/linux/example.png',
      'e2e/snapshots/metadata.json',
      'test-results/report.json',
      'dist-performance/performance-build.json',
    ])
      write(root, name, 'not a performance build input');
    expect(sourceFingerprint(root)).toBe(before);
  });
});
