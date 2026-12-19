import {describe, expect, it} from 'vitest';
import {postprocessAlphaOutput} from '../../src/engine/matteOutput';

describe('postprocessAlphaOutput', () => {
  it('min-max normalizes raw ORMBG logits into a full alpha range', () => {
    expect(Array.from(postprocessAlphaOutput([-2, 0, 2], false, 'min-max'))).toEqual([0, 128, 255]);
  });

  it('applies sigmoid to BiRefNet logits', () => {
    const result = Array.from(postprocessAlphaOutput([-2, 0, 2], false, 'sigmoid'));
    expect(result[0]).toBeGreaterThanOrEqual(30);
    expect(result[0]).toBeLessThan(34);
    expect(result[1]).toBe(128);
    expect(result[2]).toBeGreaterThan(220);
  });

  it('preserves probability-like MODNet output in auto mode', () => {
    expect(Array.from(postprocessAlphaOutput([0, 0.5, 1], false, 'auto'))).toEqual([0, 128, 255]);
  });

  it('uses sigmoid in auto mode when sampled values are outside probability range', () => {
    const result = Array.from(postprocessAlphaOutput([-2, 0, 2], false, 'auto'));
    expect(result[0]).toBeGreaterThanOrEqual(30);
    expect(result[0]).toBeLessThan(34);
  });

  it('converts float16 outputs before normalization', () => {
    // IEEE-754 half precision values: 0, 0.5, 1
    expect(Array.from(postprocessAlphaOutput(new Uint16Array([0x0000, 0x3800, 0x3c00]), true, 'auto')))
      .toEqual([0, 128, 255]);
  });

  it('returns a transparent matte for a constant min-max output rather than dividing by zero', () => {
    expect(Array.from(postprocessAlphaOutput([0.2, 0.2, 0.2], false, 'min-max'))).toEqual([0, 0, 0]);
  });
});
