import {describe, expect, it} from 'vitest';
import {evaluateMatteQuality} from '../../src/engine/qualityBenchmark';

describe('background-removal benchmark metrics', () => {
  it('produces deterministic scores for a synthetic cutout fixture', () => {
    const width = 32, height = 24;
    const truth = new Float32Array(width * height);
    const prediction = new Float32Array(width * height);
    for (let y = 4; y < 20; y++) for (let x = 8; x < 24; x++) {
      truth[y * width + x] = 1;
      prediction[y * width + x] = 1;
    }
    const metrics = evaluateMatteQuality(prediction, truth, width, height);
    expect(metrics.meanAbsoluteError).toBe(0);
    expect(metrics.intersectionOverUnion).toBe(1);
    expect(metrics.boundaryF1).toBe(1);
  });
});
