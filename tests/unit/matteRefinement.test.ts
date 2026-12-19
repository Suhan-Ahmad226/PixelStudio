import {describe, expect, it} from 'vitest';
import {
  applyGuidedAlphaFilter,
  evaluateAlphaMask,
  fillInteriorHolesInsideBoxes,
  refineAlphaMaskBytesInPlace,
  removeSmallForegroundSpecks,
} from '../../src/engine/matteRefinement';

describe('matteRefinement', () => {
  it('evaluates empty and full masks honestly', () => {
    const empty = new Float32Array(100 * 100);
    const emptyMetrics = evaluateAlphaMask(empty, 100, 100);
    expect(emptyMetrics.isEmptyMask).toBe(true);
    expect(emptyMetrics.isFullMask).toBe(false);
    expect(emptyMetrics.qualityGrade).toBe('suspicious_empty');

    const full = new Float32Array(100 * 100).fill(1);
    const fullMetrics = evaluateAlphaMask(full, 100, 100);
    expect(fullMetrics.isFullMask).toBe(true);
    expect(fullMetrics.isEmptyMask).toBe(false);
    expect(fullMetrics.qualityGrade).toBe('suspicious_full');
  });

  it('measures foreground and soft-edge ratios accurately', () => {
    const w = 100;
    const h = 100;
    const alpha = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x < 40) alpha[y * w + x] = 1.0; // 40% fg
        else if (x < 50) alpha[y * w + x] = 0.5; // 10% soft edge (also >= 0.5 fg)
      }
    }
    const metrics = evaluateAlphaMask(alpha, w, h);
    expect(metrics.isEmptyMask).toBe(false);
    expect(metrics.isFullMask).toBe(false);
    expect(metrics.foregroundRatio).toBeCloseTo(0.5, 2);
    expect(metrics.backgroundRatio).toBeCloseTo(0.5, 2);
    expect(metrics.softEdgeRatio).toBeCloseTo(0.1, 2);
  });

  it('removes tiny isolated foreground specks while keeping the main subject', () => {
    const w = 64;
    const h = 64;
    const alpha = new Float32Array(w * h);
    // Main subject 20x20 block (400 px)
    for (let y = 20; y < 40; y++) {
      for (let x = 20; x < 40; x++) {
        alpha[y * w + x] = 1.0;
      }
    }
    // Tiny isolated 2x2 noise speck (4 px)
    alpha[2 * w + 2] = 0.9;
    alpha[2 * w + 3] = 0.9;
    alpha[3 * w + 2] = 0.9;
    alpha[3 * w + 3] = 0.9;

    const removed = removeSmallForegroundSpecks(alpha, w, h, 0.002);
    expect(removed).toBe(4);
    expect(alpha[2 * w + 2]).toBe(0);
    expect(alpha[30 * w + 30]).toBe(1.0);
  });

  it('fills small enclosed interior holes inside confirmed subject boxes', () => {
    const w = 64;
    const h = 64;
    const alpha = new Float32Array(w * h);
    for (let y = 16; y <= 48; y++) {
      for (let x = 16; x <= 48; x++) {
        alpha[y * w + x] = 1.0;
      }
    }
    // Punch a small 2x2 interior hole inside the solid subject
    alpha[30 * w + 30] = 0.0;
    alpha[30 * w + 31] = 0.0;
    alpha[31 * w + 30] = 0.0;
    alpha[31 * w + 31] = 0.0;

    fillInteriorHolesInsideBoxes(alpha, w, h, [{x: 0.1, y: 0.1, width: 0.8, height: 0.8}]);
    expect(alpha[30 * w + 30]).toBeGreaterThanOrEqual(0.9);
    expect(alpha[31 * w + 31]).toBeGreaterThanOrEqual(0.9);
    // Exterior stays empty
    expect(alpha[0]).toBe(0);
  });

  it('preserves translucent mid-alpha regions during curve refinement', () => {
    const w = 12;
    const h = 12;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = 255;
      rgba[i * 4 + 1] = 255;
      rgba[i * 4 + 2] = 255;
      rgba[i * 4 + 3] = 128; // glass / wispy hair mid-alpha
    }
    refineAlphaMaskBytesInPlace(rgba, w, h, {preserveTranslucent: true});
    const centerAlpha = rgba[(6 * w + 6) * 4 + 3];
    expect(centerAlpha).toBeGreaterThan(95);
    expect(centerAlpha).toBeLessThan(165);
  });

  it('runs edge-aware guided filter while keeping solid cores untouched', () => {
    const w = 24;
    const h = 24;
    const alpha = new Float32Array(w * h);
    const guide = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const p = idx * 4;
        const fg = x >= 12;
        guide[p] = fg ? 240 : 20;
        guide[p + 1] = fg ? 240 : 20;
        guide[p + 2] = fg ? 240 : 20;
        guide[p + 3] = 255;
        alpha[idx] = x === 11 || x === 12 ? 0.5 : fg ? 1.0 : 0.0;
      }
    }
    const filtered = applyGuidedAlphaFilter(alpha, guide, w, h, {radius: 2, eps: 0.002});
    expect(filtered[2]).toBe(0);
    expect(filtered[22]).toBe(1);
    expect(filtered[10 * w + 12]).toBeGreaterThan(filtered[10 * w + 11]);
  });
});
