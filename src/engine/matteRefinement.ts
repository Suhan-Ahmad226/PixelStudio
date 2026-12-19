/**
 * PixelStudio Matte Refinement Engine
 * Pure TypedArray algorithms (zero DOM dependency) so they run safely in
 * Web Workers, main thread, and Node/Vitest unit tests.
 */

export interface AlphaMaskMetrics {
  width: number;
  height: number;
  totalPixels: number;
  foregroundRatio: number; // fraction with alpha >= 0.5
  backgroundRatio: number; // fraction with alpha <= 0.05
  softEdgeRatio: number; // fraction in (0.05, 0.95) — hair, fur, glass, anti-aliasing
  isEmptyMask: boolean; // likely failed (no subject detected)
  isFullMask: boolean; // likely failed (returned unchanged full image)
  qualityGrade: 'good' | 'soft' | 'suspicious_empty' | 'suspicious_full';
}

export interface GuidedFilterOptions {
  radius?: number;
  eps?: number; // smaller = sharper edges, larger = smoother transition
}

export interface RefineAlphaOptions {
  curveLow?: number; // 0..0.15
  curveHigh?: number; // 0.85..1.0
  speckMinAreaRatio?: number; // remove disconnected fg specks smaller than this fraction of mask area
  holeFillBoxes?: Array<{x: number; y: number; width: number; height: number}>;
  preserveTranslucent?: boolean; // keeps glass/smoke/hair mid-alphas intact
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Computes real measurable statistics from a normalized [0..1] alpha matte.
 * Never fabricates confidence scores.
 */
export function evaluateAlphaMask(
  alpha: Float32Array,
  width: number,
  height: number
): AlphaMaskMetrics {
  const totalPixels = Math.max(1, width * height);
  const len = Math.min(alpha.length, totalPixels);
  let fgCount = 0;
  let bgCount = 0;
  let softCount = 0;

  for (let i = 0; i < len; i++) {
    const a = alpha[i];
    if (a >= 0.5) fgCount++;
    if (a <= 0.05) bgCount++;
    if (a > 0.05 && a < 0.95) softCount++;
  }

  const foregroundRatio = fgCount / totalPixels;
  const backgroundRatio = bgCount / totalPixels;
  const softEdgeRatio = softCount / totalPixels;
  const isEmptyMask = foregroundRatio < 0.004;
  const isFullMask = backgroundRatio < 0.004;

  let qualityGrade: AlphaMaskMetrics['qualityGrade'] = 'good';
  if (isEmptyMask) qualityGrade = 'suspicious_empty';
  else if (isFullMask) qualityGrade = 'suspicious_full';
  else if (softEdgeRatio > 0.14) qualityGrade = 'soft';

  return {
    width,
    height,
    totalPixels,
    foregroundRatio,
    backgroundRatio,
    softEdgeRatio,
    isEmptyMask,
    isFullMask,
    qualityGrade,
  };
}

/**
 * O(N) integral-image separable box blur over a single-channel Float32Array.
 */
function boxFilterFloat(
  src: Float32Array,
  w: number,
  h: number,
  radius: number,
  scratch: Float32Array,
  dst: Float32Array
): void {
  const r = Math.max(1, Math.min(radius, Math.floor(Math.min(w, h) / 2)));

  // Horizontal pass -> scratch
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = -r; x <= r; x++) {
      const cx = x < 0 ? 0 : x >= w ? w - 1 : x;
      sum += src[row + cx];
    }
    const win = 2 * r + 1;
    scratch[row] = sum / win;
    for (let x = 1; x < w; x++) {
      const addX = x + r >= w ? w - 1 : x + r;
      const subX = x - r - 1 < 0 ? 0 : x - r - 1;
      sum += src[row + addX] - src[row + subX];
      scratch[row + x] = sum / win;
    }
  }

  // Vertical pass -> dst
  const win = 2 * r + 1;
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) {
      const cy = y < 0 ? 0 : y >= h ? h - 1 : y;
      sum += scratch[cy * w + x];
    }
    dst[x] = sum / win;
    for (let y = 1; y < h; y++) {
      const addY = y + r >= h ? h - 1 : y + r;
      const subY = y - r - 1 < 0 ? 0 : y - r - 1;
      sum += scratch[addY * w + x] - scratch[subY * w + x];
      dst[y * w + x] = sum / win;
    }
  }
}

/**
 * Edge-aware He-Sun-Tang Guided Filter applied to alpha matte guided by image luminance.
 * Preserves sharp subject boundaries, fine hair strands, fur, and translucent transitions.
 */
export function applyGuidedAlphaFilter(
  alpha: Float32Array,
  guideRgba: Uint8ClampedArray,
  width: number,
  height: number,
  options?: GuidedFilterOptions
): Float32Array {
  const n = width * height;
  if (n === 0 || width < 6 || height < 6 || alpha.length < n || guideRgba.length < n * 4) {
    return alpha;
  }

  const radius = Math.max(1, Math.min(8, options?.radius ?? 3));
  const eps = options?.eps ?? 0.0025;

  const I = new Float32Array(n);
  const II = new Float32Array(n);
  const Ip = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const lum = (0.299 * guideRgba[p] + 0.587 * guideRgba[p + 1] + 0.114 * guideRgba[p + 2]) / 255;
    I[i] = lum;
    II[i] = lum * lum;
    Ip[i] = lum * alpha[i];
  }

  const scratch = new Float32Array(n);
  const meanI = new Float32Array(n);
  const meanP = new Float32Array(n);
  const meanII = new Float32Array(n);
  const meanIp = new Float32Array(n);

  boxFilterFloat(I, width, height, radius, scratch, meanI);
  boxFilterFloat(alpha, width, height, radius, scratch, meanP);
  boxFilterFloat(II, width, height, radius, scratch, meanII);
  boxFilterFloat(Ip, width, height, radius, scratch, meanIp);

  const a = II; // reuse buffer
  const b = Ip; // reuse buffer
  for (let i = 0; i < n; i++) {
    const varI = Math.max(0, meanII[i] - meanI[i] * meanI[i]);
    const covIp = meanIp[i] - meanI[i] * meanP[i];
    const ai = covIp / (varI + eps);
    a[i] = ai;
    b[i] = meanP[i] - ai * meanI[i];
  }

  boxFilterFloat(a, width, height, radius, scratch, meanI); // meanA
  boxFilterFloat(b, width, height, radius, scratch, meanP); // meanB

  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // Only blend strongly near soft/transition bands to avoid washing out solid cores
    const orig = alpha[i];
    if (orig <= 0.02 || orig >= 0.98) {
      out[i] = orig;
    } else {
      out[i] = clamp01(meanI[i] * I[i] + meanP[i]);
    }
  }
  return out;
}

/**
 * Connected-component cleanup over foreground mask (>0.35):
 * removes tiny isolated background noise islands while preserving the main subject
 * and meaningful secondary objects (e.g. detached hair clusters, held items, multi-object scenes).
 */
export function removeSmallForegroundSpecks(
  alpha: Float32Array,
  width: number,
  height: number,
  minAreaRatio = 0.0012
): number {
  const n = width * height;
  if (n < 64) return 0;

  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  const components: Array<{startPixels: number[]; area: number; maxAlpha: number}> = [];
  let maxArea = 0;

  for (let i = 0; i < n; i++) {
    if (visited[i] || alpha[i] < 0.35) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    let maxA = alpha[i];

    while (head < tail) {
      const idx = queue[head++];
      if (alpha[idx] > maxA) maxA = alpha[idx];
      const y = (idx / width) | 0;
      const x = idx - y * width;

      if (x > 0) {
        const nb = idx - 1;
        if (!visited[nb] && alpha[nb] >= 0.35) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
      if (x + 1 < width) {
        const nb = idx + 1;
        if (!visited[nb] && alpha[nb] >= 0.35) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
      if (y > 0) {
        const nb = idx - width;
        if (!visited[nb] && alpha[nb] >= 0.35) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
      if (y + 1 < height) {
        const nb = idx + width;
        if (!visited[nb] && alpha[nb] >= 0.35) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }

    if (tail > maxArea) maxArea = tail;
    // Record seed index only for tiny candidates so we avoid massive arrays
    if (tail < Math.max(12, Math.floor(n * minAreaRatio))) {
      components.push({startPixels: [i], area: tail, maxAlpha: maxA});
    }
  }

  if (components.length === 0 || maxArea === 0) return 0;

  const minKeepArea = Math.max(8, Math.min(Math.floor(maxArea * 0.015), Math.floor(n * minAreaRatio)));
  let removed = 0;

  for (const comp of components) {
    if (comp.area >= minKeepArea) continue;
    // Flood-clear only the tiny speck component
    let head = 0;
    let tail = 0;
    const seed = comp.startPixels[0];
    if (alpha[seed] < 0.35) continue;
    queue[tail++] = seed;
    alpha[seed] = 0;
    removed++;

    while (head < tail) {
      const idx = queue[head++];
      const y = (idx / width) | 0;
      const x = idx - y * width;

      if (x > 0 && alpha[idx - 1] >= 0.35) {
        alpha[idx - 1] = 0;
        queue[tail++] = idx - 1;
        removed++;
      }
      if (x + 1 < width && alpha[idx + 1] >= 0.35) {
        alpha[idx + 1] = 0;
        queue[tail++] = idx + 1;
        removed++;
      }
      if (y > 0 && alpha[idx - width] >= 0.35) {
        alpha[idx - width] = 0;
        queue[tail++] = idx - width;
        removed++;
      }
      if (y + 1 < height && alpha[idx + width] >= 0.35) {
        alpha[idx + width] = 0;
        queue[tail++] = idx + width;
        removed++;
      }
    }
  }

  return removed;
}

/**
 * Dual-axis enclosed hole fill inside confirmed subject boxes.
 * Requires BOTH horizontal and vertical solid foreground enclosure so
 * genuine gaps (arms, legs, handle rings) remain transparently cut out.
 */
export function fillInteriorHolesInsideBoxes(
  alpha: Float32Array,
  w: number,
  h: number,
  boxes: Array<{x: number; y: number; width: number; height: number}>
): void {
  if (boxes.length === 0) return;

  const rowMarks = new Uint8Array(w * h);

  for (const box of boxes) {
    const xStart = Math.max(4, Math.floor(box.x * w));
    const yStart = Math.max(4, Math.floor(box.y * h));
    const xEnd = Math.min(w - 5, Math.ceil((box.x + box.width) * w));
    const yEnd = Math.min(h - 5, Math.ceil((box.y + box.height) * h));
    if (xEnd <= xStart || yEnd <= yStart) continue;

    for (let y = yStart; y <= yEnd; y++) {
      const row = y * w;
      let leftFg = -1;
      for (let x = xStart; x <= xEnd; x++) {
        rowMarks[row + x] = 0;
        if (alpha[row + x] >= 0.8) {
          if (leftFg >= 0 && x - leftFg > 1 && x - leftFg <= Math.max(12, Math.round(w * 0.08))) {
            for (let gx = leftFg + 1; gx < x; gx++) {
              rowMarks[row + gx] = 1;
            }
          }
          leftFg = x;
        }
      }
    }

    for (let x = xStart; x <= xEnd; x++) {
      let topFg = -1;
      for (let y = yStart; y <= yEnd; y++) {
        const idx = y * w + x;
        if (alpha[idx] >= 0.8) {
          if (topFg >= 0 && y - topFg > 1 && y - topFg <= Math.max(12, Math.round(h * 0.08))) {
            for (let gy = topFg + 1; gy < y; gy++) {
              const gIdx = gy * w + x;
              if (rowMarks[gIdx] === 1) {
                alpha[gIdx] = Math.max(alpha[gIdx], 0.94);
              }
            }
          }
          topFg = y;
        }
      }
    }
  }
}

/**
 * Gentle alpha curve refinement + stray pixel cleanup.
 * When `preserveTranslucent` is true, mid-range alpha values (glass, veil, wispy hair)
 * are preserved smoothly instead of harshly crushed to 0/255.
 */
export function refineAlphaMaskBytesInPlace(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  options?: RefineAlphaOptions
): void {
  const total = w * h;
  const rawAlpha = new Uint8Array(total);
  const preserveTranslucent = options?.preserveTranslucent ?? true;
  const lowByte = Math.round((options?.curveLow ?? (preserveTranslucent ? 0.025 : 0.04)) * 255);
  const highByte = Math.round((options?.curveHigh ?? (preserveTranslucent ? 0.96 : 0.94)) * 255);
  const span = Math.max(1, highByte - lowByte);

  for (let i = 0; i < total; i++) {
    const a = rgba[i * 4 + 3];
    if (a <= lowByte) {
      rawAlpha[i] = 0;
    } else if (a >= highByte) {
      rawAlpha[i] = 255;
    } else {
      const t = (a - lowByte) / span;
      const s = t * t * (3 - 2 * t);
      const shaped = preserveTranslucent ? t * 0.72 + s * 0.28 : t * 0.45 + s * 0.55;
      rawAlpha[i] = Math.round(shaped * 255);
    }
  }

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      const c = rawAlpha[idx];
      const p = idx * 4;
      if (y > 0 && y < h - 1 && x > 0 && x < w - 1) {
        if (c > 0 && c < 80) {
          const nSum =
            rawAlpha[idx - 1] + rawAlpha[idx + 1] + rawAlpha[idx - w] + rawAlpha[idx + w];
          if (nSum < 50) {
            rgba[p] = 255;
            rgba[p + 1] = 255;
            rgba[p + 2] = 255;
            rgba[p + 3] = 0;
            continue;
          }
        } else if (c > 175 && c < 255) {
          const minN = Math.min(
            rawAlpha[idx - 1],
            rawAlpha[idx + 1],
            rawAlpha[idx - w],
            rawAlpha[idx + w]
          );
          if (minN >= 245) {
            rgba[p] = 255;
            rgba[p + 1] = 255;
            rgba[p + 2] = 255;
            rgba[p + 3] = 255;
            continue;
          }
        }
      }
      rgba[p] = 255;
      rgba[p + 1] = 255;
      rgba[p + 2] = 255;
      rgba[p + 3] = c;
    }
  }
}
