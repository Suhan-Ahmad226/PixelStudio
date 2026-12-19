import {describe, expect, it} from 'vitest';
import {summarizeDurations} from './statistics';

describe('summarizeDurations', () => {
  it('returns deterministic median and nearest-rank p95 without mutating input', () => {
    const samples = [50, 10, 40, 20, 30];
    expect(summarizeDurations(samples)).toEqual({
      count: 5,
      min: 10,
      median: 30,
      p95: 50,
      max: 50,
    });
    expect(samples).toEqual([50, 10, 40, 20, 30]);
  });

  it('uses the arithmetic mean of the two middle values for even sample counts', () => {
    expect(summarizeDurations([40, 10, 30, 20]).median).toBe(25);
  });

  it('rejects empty, negative, and non-finite samples', () => {
    expect(() => summarizeDurations([])).toThrow(RangeError);
    expect(() => summarizeDurations([1, -1])).toThrow(RangeError);
    expect(() => summarizeDurations([1, Number.NaN])).toThrow(RangeError);
    expect(() => summarizeDurations([1, Number.POSITIVE_INFINITY])).toThrow(RangeError);
  });
});
