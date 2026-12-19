/** Geometry helpers for model input preparation. */
export interface LetterboxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Largest aspect-ratio-preserving rectangle that fits a square model canvas. */
export function calculateLetterboxRect(
  sourceWidth: number,
  sourceHeight: number,
  targetSize: number
): LetterboxRect {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    !Number.isFinite(targetSize) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0 ||
    targetSize <= 0
  ) {
    throw new RangeError('Image dimensions and target size must be positive finite numbers.');
  }
  const scale = Math.min(targetSize / sourceWidth, targetSize / sourceHeight);
  const w = Math.max(1, Math.round(sourceWidth * scale));
  const h = Math.max(1, Math.round(sourceHeight * scale));
  return {x: Math.floor((targetSize - w) / 2), y: Math.floor((targetSize - h) / 2), w, h};
}
