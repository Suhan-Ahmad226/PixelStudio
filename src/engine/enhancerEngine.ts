import {EnhanceState} from '../types/studio';

/**
 * Local algorithmic enhancement pipeline:
 * - Adaptive shadow/low-light gamma lift
 * - Spatial noise reduction (3x3 edge-preserving smoothing)
 * - Unsharp-mask deblurring
 * - Gray-world automatic color balance restoration
 */
export function applyEnhancementPipeline(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  enhance: EnhanceState
) {
  const src = ctx.getImageData(0, 0, width, height);
  const d = src.data;

  // 1. Auto color balance restoration (Gray-World)
  if (enhance.colorRestore) {
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10) continue;
      sumR += d[i];
      sumG += d[i + 1];
      sumB += d[i + 2];
      count++;
    }
    if (count > 0) {
      const avgR = sumR / count;
      const avgG = sumG / count;
      const avgB = sumB / count;
      const gray = (avgR + avgG + avgB) / 3;
      const gainR = Math.min(1.4, Math.max(0.7, gray / Math.max(1, avgR)));
      const gainG = Math.min(1.4, Math.max(0.7, gray / Math.max(1, avgG)));
      const gainB = Math.min(1.4, Math.max(0.7, gray / Math.max(1, avgB)));
      for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.min(255, d[i] * gainR);
        d[i + 1] = Math.min(255, d[i + 1] * gainG);
        d[i + 2] = Math.min(255, d[i + 2] * gainB);
      }
    }
  }

  // 2. Low-light shadow lift (non-linear tone curve via O(1) 256-entry LUT)
  if (enhance.lowLightBoost > 0) {
    const strength = enhance.lowLightBoost / 100;
    const gamma = 1 - strength * 0.42;
    const lut = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) {
      lut[v] = Math.round(Math.pow(v / 255, gamma) * 255);
    }
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      d[i] = lut[d[i]];
      d[i + 1] = lut[d[i + 1]];
      d[i + 2] = lut[d[i + 2]];
    }
  }

  // 3. Edge-preserving spatial denoise
  if (enhance.denoise > 0) {
    const blend = Math.min(0.85, enhance.denoise / 110);
    const copy = new Uint8ClampedArray(d);
    const threshold = 32;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          let sum = center;
          let weightSum = 1;
          const neighbors = [
            copy[((y - 1) * width + x) * 4 + c],
            copy[((y + 1) * width + x) * 4 + c],
            copy[(y * width + x - 1) * 4 + c],
            copy[(y * width + x + 1) * 4 + c],
          ];
          for (const n of neighbors) {
            if (Math.abs(n - center) < threshold) {
              sum += n;
              weightSum++;
            }
          }
          const smoothed = sum / weightSum;
          d[idx + c] = center * (1 - blend) + smoothed * blend;
        }
      }
    }
  }

  // 4. Unsharp mask deblurring
  if (enhance.deblur > 0) {
    const amount = (enhance.deblur / 100) * 1.35;
    const copy = new Uint8ClampedArray(d);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) {
          const blurAvg =
            (copy[((y - 1) * width + x) * 4 + c] +
              copy[((y + 1) * width + x) * 4 + c] +
              copy[(y * width + x - 1) * 4 + c] +
              copy[(y * width + x + 1) * 4 + c] +
              copy[idx + c]) /
            5;
          const detail = copy[idx + c] - blurAvg;
          d[idx + c] = Math.min(255, Math.max(0, copy[idx + c] + detail * amount));
        }
      }
    }
  }

  ctx.putImageData(src, 0, 0);
}
