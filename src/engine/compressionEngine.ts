import {CompressionMode, CompressionResult, OutputFormat} from '../types/studio';
import {encodeCanvasByFormat} from './encoders';

export async function compressToTargetSize(
  canvas: HTMLCanvasElement,
  format: OutputFormat,
  targetKB: number,
  dpi = 96
): Promise<CompressionResult> {
  const targetBytes = Math.max(1024, Math.round(targetKB * 1024));

  // PNG and BMP are lossless; quality parameter does not reduce file size in canvas.toBlob
  if (format === 'image/png' || format === 'image/bmp' || format === 'image/x-icon') {
    const blob = await encodeCanvasByFormat(canvas, format, 100, dpi);
    if (blob.size <= targetBytes) {
      return {
        blob,
        actualSize: blob.size,
        achievedQuality: 100,
        targetAchieved: true,
        message: `Target achieved (${formatBytes(blob.size)} <= ${targetKB} KB).`,
      };
    }
    // Calculate approximate scale ratio needed
    const ratio = Math.sqrt(targetBytes / blob.size) * 0.92;
    return {
      blob,
      actualSize: blob.size,
      achievedQuality: 100,
      targetAchieved: false,
      message: `${format.replace('image/', '').toUpperCase()} is lossless (${formatBytes(blob.size)}). Switch to JPG/WebP or scale dimensions to reach ${targetKB} KB.`,
      recommendedWidth: Math.max(64, Math.round(canvas.width * ratio)),
      recommendedHeight: Math.max(64, Math.round(canvas.height * ratio)),
    };
  }

  // First test maximum quality
  const maxBlob = await encodeCanvasByFormat(canvas, format, 96, dpi);
  if (maxBlob.size <= targetBytes) {
    return {
      blob: maxBlob,
      actualSize: maxBlob.size,
      achievedQuality: 96,
      targetAchieved: true,
      message: `Target achieved at 96% quality (${formatBytes(maxBlob.size)}).`,
    };
  }

  // Binary search over quality [5..95]
  let low = 5;
  let high = 95;
  let bestBlob: Blob | null = null;
  let bestQuality = 5;

  for (let step = 0; step < 9; step++) {
    const mid = Math.round((low + high) / 2);
    const candidate = await encodeCanvasByFormat(canvas, format, mid, dpi);
    if (candidate.size <= targetBytes) {
      bestBlob = candidate;
      bestQuality = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
    if (low > high) break;
  }

  if (bestBlob) {
    return {
      blob: bestBlob,
      actualSize: bestBlob.size,
      achievedQuality: bestQuality,
      targetAchieved: true,
      message: `Target achieved at ${bestQuality}% quality (${formatBytes(bestBlob.size)}).`,
    };
  }

  // Minimum quality still above targetBytes -> report honest failure & recommend scale
  const minBlob = await encodeCanvasByFormat(canvas, format, 5, dpi);
  const scaleRatio = Math.max(0.2, Math.min(0.9, Math.sqrt(targetBytes / minBlob.size) * 0.9));
  return {
    blob: minBlob,
    actualSize: minBlob.size,
    achievedQuality: 5,
    targetAchieved: false,
    message: `Smallest possible size at ${canvas.width}×${canvas.height} is ${formatBytes(minBlob.size)} (above ${targetKB} KB). Reduce dimensions to hit target without severe artifacts.`,
    recommendedWidth: Math.max(64, Math.round(canvas.width * scaleRatio)),
    recommendedHeight: Math.max(64, Math.round(canvas.height * scaleRatio)),
  };
}

export async function compressByMode(
  canvas: HTMLCanvasElement,
  format: OutputFormat,
  mode: CompressionMode,
  customQuality: number,
  targetKB: number | null,
  dpi = 96
): Promise<CompressionResult> {
  if (mode === 'target-size' && targetKB && targetKB > 0) {
    return compressToTargetSize(canvas, format, targetKB, dpi);
  }

  let quality = customQuality;
  if (mode === 'auto') quality = 82;
  else if (mode === 'balanced') quality = 78;
  else if (mode === 'lossy') quality = 65;
  else if (mode === 'lossless') quality = 100;

  const effectiveFormat: OutputFormat = mode === 'lossless' && format === 'image/jpeg' ? 'image/png' : format;
  const blob = await encodeCanvasByFormat(canvas, effectiveFormat, quality, dpi);

  return {
    blob,
    actualSize: blob.size,
    achievedQuality: quality,
    targetAchieved: true,
    message: `Encoded at ${quality}% quality (${formatBytes(blob.size)}).`,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}
