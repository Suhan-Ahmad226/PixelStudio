/**
 * Lightweight, browser-local OCR image preparation.
 *
 * Keeps all source pixels on-device. The default contrast mode is deliberately
 * grayscale rather than hard thresholding so Bengali vowel signs and matras
 * are less likely to disappear on low-resolution scans.
 */
export type OcrPreprocessMode = 'original' | 'enhanced' | 'binarized';

const MAX_OCR_DIMENSION = 3200;
const UPSCALE_BELOW = 1800;

export function calculateOtsuThreshold(histogram: ArrayLike<number>): number {
  if (histogram.length !== 256) {
    throw new RangeError('Otsu threshold requires a 256-bin grayscale histogram.');
  }
  let total = 0;
  let weightedTotal = 0;
  for (let i = 0; i < 256; i++) {
    const count = histogram[i] || 0;
    total += count;
    weightedTotal += i * count;
  }
  if (total === 0) return 127;

  let backgroundWeight = 0;
  let backgroundSum = 0;
  let bestVariance = -1;
  let bestThreshold = 127;
  for (let threshold = 0; threshold < 256; threshold++) {
    const count = histogram[threshold] || 0;
    backgroundWeight += count;
    if (backgroundWeight === 0) continue;
    const foregroundWeight = total - backgroundWeight;
    if (foregroundWeight === 0) break;
    backgroundSum += threshold * count;
    const backgroundMean = backgroundSum / backgroundWeight;
    const foregroundMean = (weightedTotal - backgroundSum) / foregroundWeight;
    const difference = backgroundMean - foregroundMean;
    const variance = backgroundWeight * foregroundWeight * difference * difference;
    if (variance > bestVariance) {
      bestVariance = variance;
      bestThreshold = threshold;
    }
  }
  return bestThreshold;
}

function percentile(histogram: Uint32Array, total: number, fraction: number): number {
  const target = total * fraction;
  let accumulated = 0;
  for (let i = 0; i < histogram.length; i++) {
    accumulated += histogram[i];
    if (accumulated >= target) return i;
  }
  return 255;
}

/**
 * Creates a bounded-size OCR canvas from an image or PDF page.
 * The caller owns the returned canvas and should zero its dimensions in finally.
 */
export function prepareOcrCanvas(
  source: CanvasImageSource,
  mode: OcrPreprocessMode = 'enhanced'
): HTMLCanvasElement {
  const sizedSource = source as CanvasImageSource & {
    width?: number;
    height?: number;
    videoWidth?: number;
    videoHeight?: number;
    displayWidth?: number;
    displayHeight?: number;
  };
  const sourceWidth = sizedSource.width || sizedSource.videoWidth || sizedSource.displayWidth || 0;
  const sourceHeight = sizedSource.height || sizedSource.videoHeight || sizedSource.displayHeight || 0;
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new RangeError('OCR source has invalid image dimensions.');
  }

  const longestSide = Math.max(sourceWidth, sourceHeight);
  const scale = longestSide < UPSCALE_BELOW
    ? Math.min(2, UPSCALE_BELOW / longestSide)
    : Math.min(1, MAX_OCR_DIMENSION / longestSide);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext('2d', {willReadFrequently: mode !== 'original'});
  if (!context) throw new Error('Unable to prepare the image for OCR.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (mode === 'original') return canvas;

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = image.data;
  const histogram = new Uint32Array(256);
  const luminanceAt = (index: number) =>
    Math.max(0, Math.min(255, Math.round(0.299 * pixels[index] + 0.587 * pixels[index + 1] + 0.114 * pixels[index + 2])));

  for (let i = 0; i < pixels.length; i += 4) histogram[luminanceAt(i)]++;
  const pixelCount = canvas.width * canvas.height;
  const low = percentile(histogram, pixelCount, 0.02);
  const high = percentile(histogram, pixelCount, 0.98);
  const range = Math.max(1, high - low);
  const normalizedHistogram = new Uint32Array(256);

  for (let i = 0; i < pixels.length; i += 4) {
    const gray = Math.max(0, Math.min(255, Math.round(((luminanceAt(i) - low) / range) * 255)));
    normalizedHistogram[gray]++;
    pixels[i] = gray;
    pixels[i + 1] = gray;
    pixels[i + 2] = gray;
  }

  if (mode === 'binarized') {
    const threshold = calculateOtsuThreshold(normalizedHistogram);
    for (let i = 0; i < pixels.length; i += 4) {
      const value = pixels[i] >= threshold ? 255 : 0;
      pixels[i] = value;
      pixels[i + 1] = value;
      pixels[i + 2] = value;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}
