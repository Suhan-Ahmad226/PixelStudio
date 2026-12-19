import {describe, expect, it} from 'vitest';
import {evaluateMatteQuality} from '../../src/engine/qualityBenchmark';

describe('evaluateMatteQuality', () => {
  it('returns perfect scores for identical mattes', () => {
    const truth = new Float32Array(100);
    for (let y = 2; y < 8; y++) for (let x = 2; x < 8; x++) truth[y * 10 + x] = 1;
    const metrics = evaluateMatteQuality(truth, truth, 10, 10);
    expect(metrics.meanAbsoluteError).toBe(0);
    expect(metrics.intersectionOverUnion).toBe(1);
    expect(metrics.precision).toBe(1);
    expect(metrics.recall).toBe(1);
    expect(metrics.boundaryF1).toBe(1);
  });
  it('penalizes missing foreground pixels', () => {
    const truth = new Float32Array(100), prediction = new Float32Array(100);
    for (let y = 2; y < 8; y++) for (let x = 2; x < 8; x++) truth[y * 10 + x] = 1;
    for (let y = 2; y < 8; y++) for (let x = 3; x < 8; x++) prediction[y * 10 + x] = 1;
    const metrics = evaluateMatteQuality(prediction, truth, 10, 10, 0.5, 0);
    expect(metrics.meanAbsoluteError).toBeGreaterThan(0);
    expect(metrics.intersectionOverUnion).toBeLessThan(1);
    expect(metrics.recall).toBeLessThan(1);
    expect(metrics.boundaryF1).toBeLessThan(1);
  });
  it('rejects mismatched buffers', () => {
    expect(() => evaluateMatteQuality(new Float32Array(2), new Float32Array(3), 2, 2)).toThrow(RangeError);
  });
});
