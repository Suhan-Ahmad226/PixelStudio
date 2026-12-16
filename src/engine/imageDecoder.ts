import exifr from 'exifr';
import {DecodedImage} from '../types/studio';
import {MAX_IMAGE_DIMENSION, MAX_IMAGE_PIXELS, sanitizeSvgContent, validateImageFile} from './fileValidation';

function checkAnimatedGif(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 10) return false;
  if (bytes[0] !== 0x47 || bytes[1] !== 0x49 || bytes[2] !== 0x46) return false;
  // Count Graphic Control Extension blocks (0x21 0xF9 0x04) or Image Descriptors (0x2C)
  let imageCount = 0;
  for (let i = 10; i < bytes.length - 3; i++) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) {
      imageCount++;
      if (imageCount > 1) return true;
    }
  }
  return false;
}

export async function decodeImageFile(file: File): Promise<DecodedImage> {
  const validation = await validateImageFile(file, false);
  if (!validation.valid) {
    throw new Error(validation.errorMessage || 'File validation failed.');
  }

  let workingBlob: Blob = file;
  let isAnimatedGif = false;

  if (validation.detectedMime === 'image/svg+xml') {
    const svgText = await file.text();
    const {safe, sanitized, reason} = sanitizeSvgContent(svgText);
    if (!safe) {
      throw new Error(reason || 'Invalid or unsafe SVG file.');
    }
    workingBlob = new Blob([sanitized], {type: 'image/svg+xml'});
  } else if (validation.detectedMime === 'image/gif') {
    const buf = await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer();
    isAnimatedGif = checkAnimatedGif(buf);
  }

  const objectUrl = URL.createObjectURL(workingBlob);

  try {
    const img = await loadImageElement(objectUrl);
    if (img.naturalWidth === 0 || img.naturalHeight === 0) {
      throw new Error('Image dimensions could not be decoded. The file may be corrupted.');
    }
    if (img.naturalWidth > MAX_IMAGE_DIMENSION || img.naturalHeight > MAX_IMAGE_DIMENSION) {
      throw new Error(
        `Image dimensions (${img.naturalWidth}×${img.naturalHeight}) exceed the ${MAX_IMAGE_DIMENSION}px browser safety limit.`
      );
    }
    if (img.naturalWidth * img.naturalHeight > MAX_IMAGE_PIXELS) {
      throw new Error(
        `This image contains more than ${Math.round(MAX_IMAGE_PIXELS / 1_000_000)} megapixels. Please resize it before editing to avoid running out of browser memory.`
      );
    }

    let bitmap: ImageBitmap | null = null;
    if ('createImageBitmap' in window && validation.detectedMime !== 'image/svg+xml') {
      try {
        bitmap = await createImageBitmap(workingBlob);
      } catch {
        bitmap = null;
      }
    }

    let exif: Record<string, unknown> | null = null;
    try {
      if (['image/jpeg', 'image/tiff', 'image/webp', 'image/avif', 'image/heic'].includes(validation.detectedMime)) {
        const parsed = await exifr.parse(file, {tiff: true, exif: true, gps: true});
        if (parsed && typeof parsed === 'object') {
          exif = parsed as Record<string, unknown>;
        }
      }
    } catch {
      exif = null;
    }

    return {
      id: crypto.randomUUID(),
      fileName: file.name,
      mimeType: validation.detectedMime || file.type || 'image/png',
      originalSize: file.size,
      width: img.naturalWidth,
      height: img.naturalHeight,
      objectUrl,
      bitmap,
      imageElement: img,
      exif,
      isAnimatedGif,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    if (validation.detectedMime === 'image/heic' || validation.detectedMime === 'image/avif') {
      throw new Error(
        `Your current browser cannot natively decode ${validation.detectedMime.replace('image/', '').toUpperCase()} images. Please convert to JPG or PNG on your device first, or use Safari/Chrome.`
      );
    }
    if (validation.detectedMime === 'image/tiff') {
      throw new Error('TIFF decoding is not natively supported by this browser. Please export as PNG, JPG, or WebP.');
    }
    throw err instanceof Error ? err : new Error('Failed to decode image.');
  }
}

export async function decodeImageFromUrl(url: string, fileName: string): Promise<DecodedImage> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Failed to load sample image.');
  }
  const blob = await response.blob();
  const file = new File([blob], fileName, {type: blob.type || 'image/jpeg'});
  return decodeImageFile(file);
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed. The file may be corrupted or unsupported in this browser.'));
    img.src = src;
  });
}

export function releaseDecodedImage(doc: DecodedImage | null | undefined) {
  if (!doc) return;
  try {
    URL.revokeObjectURL(doc.objectUrl);
  } catch {
    // ignore
  }
  try {
    doc.bitmap?.close();
  } catch {
    // ignore
  }
}
