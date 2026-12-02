import { describe, expect, it } from 'vitest';

import { distribution, validateMeasuredRuns } from '@duofollow/e2e/performance/statistics';

describe('baseline statistics', () => {
  it('preserves original samples and reports median and spread', () => {
    const samples = [7, 1, 3, 9, 2];
    expect(distribution(samples)).toEqual({ samples: 5, min: 1, median: 3, max: 9, spread: 8 });
    expect(samples).toEqual([7, 1, 3, 9, 2]);
    expect(distribution([2, 4]).median).toBe(3);
  });
  it.each([{ values: [] }, { values: [NaN] }, { values: [Infinity] }, { values: [-1] }])(
    'rejects invalid measurements $values',
    ({ values }) => {
      expect(() => distribution(values)).toThrow('finite non-negative');
    },
  );
  it('requires five complete runs in a consistent scenario order', () => {
    const good = () => [{ name: 'search' }, { name: 'sort' }];
    expect(() => validateMeasuredRuns(Array.from({ length: 5 }, good))).not.toThrow();
    expect(() => validateMeasuredRuns(Array.from({ length: 4 }, good))).toThrow('Incomplete');
    expect(() => validateMeasuredRuns([good(), good(), good(), good(), good().reverse()])).toThrow(
      'Inconsistent',
    );
    expect(() =>
      validateMeasuredRuns(
        Array.from({ length: 5 }, () => [{ name: 'search' }, { name: 'search' }]),
      ),
    ).toThrow('Duplicate');
  });
});
