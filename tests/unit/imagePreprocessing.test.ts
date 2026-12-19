import {describe, expect, it} from 'vitest';
import {calculateLetterboxRect} from '../../src/engine/imagePreprocessing';

describe('calculateLetterboxRect', () => {
  it('preserves landscape aspect ratio and centers vertically', () => {
    expect(calculateLetterboxRect(1600, 900, 1024)).toEqual({x: 0, y: 224, w: 1024, h: 576});
  });
  it('preserves portrait aspect ratio and centers horizontally', () => {
    expect(calculateLetterboxRect(900, 1600, 1024)).toEqual({x: 224, y: 0, w: 576, h: 1024});
  });
  it('does not stretch near-square images', () => {
    const rect = calculateLetterboxRect(1200, 1000, 1024);
    expect(rect.w / rect.h).toBeCloseTo(1.2, 2);
    expect(rect.x).toBe(0);
    expect(rect.y).toBeGreaterThan(0);
  });
  it('rejects invalid dimensions', () => {
    expect(() => calculateLetterboxRect(0, 100, 1024)).toThrow(RangeError);
  });
});
