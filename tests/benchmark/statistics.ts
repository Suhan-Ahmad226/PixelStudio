export interface DistributionSummary {
  count: number;
  min: number;
  median: number;
  p95: number;
  max: number;
}

/** Summarize finite, non-negative duration samples using nearest-rank p95. */
export function summarizeDurations(samples: readonly number[]): DistributionSummary {
  if (samples.length === 0) {
    throw new RangeError('At least one duration sample is required.');
  }
  if (samples.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new RangeError('Duration samples must be finite, non-negative numbers.');
  }

  const sorted = [...samples].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
  const p95Index = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);

  return {
    count: sorted.length,
    min: sorted[0],
    median,
    p95: sorted[p95Index],
    max: sorted[sorted.length - 1],
  };
}
