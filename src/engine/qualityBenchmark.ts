export interface MatteQualityMetrics {
  meanAbsoluteError: number;
  intersectionOverUnion: number;
  precision: number;
  recall: number;
  boundaryF1: number;
  pixelCount: number;
}

/** Compare a normalized alpha matte with a same-sized ground-truth matte. */
export function evaluateMatteQuality(
  prediction: Float32Array,
  groundTruth: Float32Array,
  width: number,
  height: number,
  threshold = 0.5,
  boundaryTolerance = 1
): MatteQualityMetrics {
  const pixelCount = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 ||
      prediction.length !== pixelCount || groundTruth.length !== pixelCount) {
    throw new RangeError('Prediction and ground truth must match the positive image dimensions.');
  }
  if (threshold < 0 || threshold > 1 || boundaryTolerance < 0) {
    throw new RangeError('Threshold must be in [0, 1] and boundary tolerance must be non-negative.');
  }
  let absoluteError = 0;
  let intersection = 0;
  let union = 0;
  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  const predBoundary = new Uint8Array(pixelCount);
  const truthBoundary = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const p = Math.min(1, Math.max(0, prediction[i]));
    const g = Math.min(1, Math.max(0, groundTruth[i]));
    absoluteError += Math.abs(p - g);
    const pb = p >= threshold;
    const gb = g >= threshold;
    if (pb && gb) { intersection++; truePositive++; }
    if (pb || gb) union++;
    if (pb && !gb) falsePositive++;
    if (!pb && gb) falseNegative++;
  }
  const markBoundaries = (mask: Float32Array, output: Uint8Array) => {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const inside = mask[idx] >= threshold;
      if ((x > 0 && (mask[idx - 1] >= threshold) !== inside) ||
          (x + 1 < width && (mask[idx + 1] >= threshold) !== inside) ||
          (y > 0 && (mask[idx - width] >= threshold) !== inside) ||
          (y + 1 < height && (mask[idx + width] >= threshold) !== inside)) output[idx] = 1;
    }
  };
  markBoundaries(prediction, predBoundary);
  markBoundaries(groundTruth, truthBoundary);
  const matched = (source: Uint8Array, target: Uint8Array) => {
    let count = 0;
    const r = Math.floor(boundaryTolerance);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (!source[y * width + x]) continue;
      let found = false;
      for (let dy = -r; dy <= r && !found; dy++) for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && target[ny * width + nx]) {
          found = true;
          break;
        }
      }
      if (found) count++;
    }
    return count;
  };
  const predCount = predBoundary.reduce((sum, value) => sum + value, 0);
  const truthCount = truthBoundary.reduce((sum, value) => sum + value, 0);
  const boundaryPrecision = predCount ? matched(predBoundary, truthBoundary) / predCount : truthCount ? 0 : 1;
  const boundaryRecall = truthCount ? matched(truthBoundary, predBoundary) / truthCount : predCount ? 0 : 1;
  const boundaryF1 = boundaryPrecision + boundaryRecall
    ? 2 * boundaryPrecision * boundaryRecall / (boundaryPrecision + boundaryRecall)
    : 0;
  return {
    meanAbsoluteError: absoluteError / pixelCount,
    intersectionOverUnion: union ? intersection / union : 1,
    precision: truePositive + falsePositive ? truePositive / (truePositive + falsePositive) : 1,
    recall: truePositive + falseNegative ? truePositive / (truePositive + falseNegative) : 1,
    boundaryF1,
    pixelCount,
  };
}
