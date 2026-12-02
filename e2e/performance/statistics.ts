export function distribution(samples: number[]) {
  if (!samples.length || samples.some((value) => !Number.isFinite(value) || value < 0))
    throw new Error('Expected finite non-negative measurements');
  const sorted = [...samples].sort((a, b) => a - b),
    middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return {
    samples: samples.length,
    min: sorted[0],
    median,
    max: sorted.at(-1)!,
    spread: sorted.at(-1)! - sorted[0],
  };
}

export function validateMeasuredRuns<T extends { name: string }>(runs: T[][], expectedRuns = 5) {
  if (runs.length !== expectedRuns || !runs[0]?.length)
    throw new Error('Incomplete performance runs');
  const names = runs[0].map(({ name }) => name);
  if (new Set(names).size !== names.length) throw new Error('Duplicate performance scenario name');
  if (
    runs.some(
      (run) =>
        run.length !== names.length || run.some((sample, index) => sample.name !== names[index]),
    )
  )
    throw new Error('Inconsistent performance scenario order');
}
