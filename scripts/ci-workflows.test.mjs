import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';

const workflow = (name) =>
  yaml.load(readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8'));
const publication = workflow('deploy');
const quality = workflow('quality-checks');
const browsers = workflow('browser-tests');
const { build, deploy } = publication.jobs;
const allSuccess = { quality: 'success', browsers: 'success', build: 'success' };
const actionStep = (job, name) => {
  const steps = job.steps.filter((step) => step.uses?.startsWith(`actions/${name}@`));
  expect(steps).toHaveLength(1);
  return steps[0];
};
const lookup = (context, key) => {
  expect(Object.hasOwn(context, key), `Unknown workflow binding: ${key}`).toBe(true);
  return context[key];
};
const interpolate = (value, context) => {
  const result = value.replace(/\$\{\{\s*([\w.]+)\s*\}\}/g, (_, key) => lookup(context, key));
  expect(result).not.toContain('${{');
  return result;
};

// Evaluate the checked-in branch/result guards, not a duplicated predicate. This intentionally
// supports only their conjunction of equality clauses; a new expression requires an explicit review.
function allows(job, results = allSuccess, ref = 'refs/heads/main') {
  const context = { 'github.ref': ref };
  for (const [id, result] of Object.entries(results)) context[`needs.${id}.result`] = result;
  const source = job.if.trim();
  expect(source.startsWith('${{') && source.endsWith('}}')).toBe(true);
  return source
    .slice(3, -2)
    .split('&&')
    .map((clause) => {
      const match = /^\s*([\w.]+)\s*==\s*'([^']*)'\s*$/.exec(clause);
      expect(match, `Unsupported publication condition: ${clause}`).not.toBeNull();
      return lookup(context, match[1]) === match[2];
    })
    .every(Boolean);
}

function buildArtifact(runId, attempt) {
  const context = { 'github.run_id': String(runId), 'github.run_attempt': String(attempt) };
  context['env.PAGES_ARTIFACT_NAME'] = interpolate(build.env.PAGES_ARTIFACT_NAME, context);
  const uploaded = interpolate(actionStep(build, 'upload-pages-artifact').with.name, context);
  const output = interpolate(build.outputs.artifact_name, context);
  expect(output).toBe(uploaded);
  expect(uploaded).toMatch(/^[a-zA-Z0-9_-]+$/);
  return output;
}

describe('mandatory Pages checks', () => {
  it('calls local workflows from the caller commit and preserves PR/manual entry points', () => {
    expect(publication.on.push.branches).toEqual(['main']);
    expect(publication.on).toHaveProperty('workflow_dispatch');
    expect(publication.on).not.toHaveProperty('pull_request');
    for (const [job, name, called] of [
      [publication.jobs.quality, 'quality-checks', quality],
      [publication.jobs.browsers, 'browser-tests', browsers],
    ]) {
      expect(job.uses).toBe(`./.github/workflows/${name}.yml`);
      expect(job.secrets).toBeUndefined();
      expect(called.on).toHaveProperty('workflow_call');
      expect(called.on).toHaveProperty('pull_request');
      expect(called.on).toHaveProperty('workflow_dispatch');
    }
    for (const document of [publication, quality, browsers]) {
      for (const job of Object.values(document.jobs)) {
        for (const step of job.steps ?? []) {
          if (step.uses?.startsWith('actions/checkout@')) {
            expect(step.with?.ref).toBeUndefined();
            expect(step.with?.['persist-credentials']).toBe(false);
          }
        }
      }
    }
  });

  it('waits for both check workflows before building and for all required results before publishing', () => {
    expect(build.needs).toEqual(['quality', 'browsers']);
    expect(deploy.needs).toEqual(['quality', 'browsers', 'build']);
    expect(allows(build)).toBe(true);
    expect(allows(deploy)).toBe(true);
  });

  it.each(
    ['quality', 'browsers', 'build'].flatMap((id) =>
      ['failure', 'cancelled', 'skipped'].map((result) => [id, result]),
    ),
  )('blocks publication when %s is %s', (id, result) => {
    const results = { ...allSuccess, [id]: result };
    expect(allows(deploy, results)).toBe(false);
    if (id !== 'build') expect(allows(build, results)).toBe(false);
  });

  it.each(['refs/heads/feature-ci', 'refs/tags/v1.0.0', 'refs/pull/42/merge'])(
    'keeps build and publication disabled on %s',
    (ref) => {
      expect(allows(build, allSuccess, ref)).toBe(false);
      expect(allows(deploy, allSuccess, ref)).toBe(false);
    },
  );

  it('does not mask failures in required jobs or their command steps', () => {
    for (const document of [publication, quality, browsers]) {
      for (const job of Object.values(document.jobs)) {
        expect(job['continue-on-error']).toBeUndefined();
        for (const step of job.steps ?? []) expect(step['continue-on-error']).toBeUndefined();
      }
    }
    const codeCommands = quality.jobs.quality.steps.map((step) => step.run).filter(Boolean);
    expect(codeCommands).toEqual(
      expect.arrayContaining(['npm test', 'npm run lint', 'npm run format:check']),
    );
    expect(Object.keys(browsers.jobs)).toEqual(['browser', 'edge', 'firefox']);
    const commands = (id) => browsers.jobs[id].steps.map((step) => step.run).filter(Boolean);
    expect(commands('browser')).toContain('npm run test:browser:docker');
    expect(commands('browser')).toContain('npm run test:performance:render:docker');
    expect(commands('edge')).toContain('npm run test:edge');
    expect(commands('firefox')).toEqual(
      expect.arrayContaining([
        'npm run extension:firefox:lint',
        'npm run test:firefox:extension',
        'npm run test:firefox',
      ]),
    );
  });

  it('grants Pages and OIDC writes only to the publishing job', () => {
    for (const document of [publication, quality, browsers])
      expect(document.permissions).toEqual({ contents: 'read' });
    for (const [id, job] of Object.entries(publication.jobs))
      if (id !== 'deploy') expect(job.permissions).toBeUndefined();
    for (const document of [quality, browsers])
      for (const job of Object.values(document.jobs)) expect(job.permissions).toBeUndefined();
    expect(deploy.permissions).toEqual({ contents: 'read', pages: 'write', 'id-token': 'write' });
    expect(build.environment).toBeUndefined();
    expect(deploy.environment.name).toBe('github-pages');
    expect(build['timeout-minutes']).toBeGreaterThan(0);
    expect(deploy['timeout-minutes']).toBeGreaterThan(0);
    expect(actionStep(build, 'upload-pages-artifact').with.path).toBe('dist');
  });

  it('keeps independent manual checks from cancelling checks inside a deployment', () => {
    const caller = { 'github.workflow': publication.name, 'github.ref': 'refs/heads/main' };
    const groups = [publication.concurrency.group];
    for (const document of [quality, browsers]) {
      const calledGroup = interpolate(document.concurrency.group, caller);
      const manualGroup = interpolate(document.concurrency.group, {
        ...caller,
        'github.workflow': document.name,
      });
      expect(calledGroup).not.toBe(manualGroup);
      groups.push(calledGroup, manualGroup);
    }
    expect(new Set(groups).size).toBe(groups.length);
  });
});

describe('Pages build receipt', () => {
  it('uses distinct artifact names for different build attempts and runs', () => {
    const names = [buildArtifact(100, 1), buildArtifact(100, 2), buildArtifact(101, 1)];
    expect(new Set(names).size).toBe(3);
  });

  it('reuses the successful build output when only publication is retried', () => {
    const built = buildArtifact(100, 1);
    const context = {
      'github.run_id': '100',
      'github.run_attempt': '2',
      'needs.build.outputs.artifact_name': built,
    };
    const selected = interpolate(actionStep(deploy, 'deploy-pages').with.artifact_name, context);
    expect(selected).toBe(built);
    expect(selected).not.toBe(buildArtifact(100, 2));
  });

  it('selects the rebuilt artifact when a build is repeated despite duplicate legacy names', () => {
    const previous = buildArtifact(100, 1),
      current = buildArtifact(100, 2);
    const selected = interpolate(actionStep(deploy, 'deploy-pages').with.artifact_name, {
      'needs.build.outputs.artifact_name': current,
    });
    const metadata = ['github-pages', 'github-pages', previous, current];
    expect(metadata.filter((name) => name === selected)).toEqual([current]);
  });
});
