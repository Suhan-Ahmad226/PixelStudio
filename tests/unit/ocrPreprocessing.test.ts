import {describe, expect, it} from 'vitest';
import {calculateOtsuThreshold} from '../../src/engine/ocrPreprocessing';

describe('OCR preprocessing thresholding', () => {
  it('returns a safe fallback for an empty histogram', () => {
    expect(calculateOtsuThreshold(new Uint32Array(256))).toBe(127);
  });

  it('separates a bimodal dark-text and light-paper histogram', () => {
    const histogram = new Uint32Array(256);
    histogram[20] = 500;
    histogram[235] = 1500;
    const threshold = calculateOtsuThreshold(histogram);
    expect(threshold).toBeGreaterThanOrEqual(20);
    expect(threshold).toBeLessThan(235);
  });

  it('rejects malformed histograms', () => {
    expect(() => calculateOtsuThreshold([0, 1, 2])).toThrow('256-bin');
  });
});
