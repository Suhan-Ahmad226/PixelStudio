import {OutputFormat} from '../types/studio';

export function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Browser failed to encode format ${mime}.`));
          return;
        }
        resolve(blob);
      },
      mime,
      quality
    );
  });
}

// Pure TypeScript 24-bit BMP encoder (always valid Windows Bitmap)
export function encodeCanvasToBmp(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable for BMP encoding.');
  const {data} = ctx.getImageData(0, 0, w, h);

  const rowStride = Math.floor((w * 3 + 3) / 4) * 4;
  const pixelArraySize = rowStride * h;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BITMAPFILEHEADER
  view.setUint8(0, 0x42); // B
  view.setUint8(1, 0x4d); // M
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true); // pixel data offset

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // bpp
  view.setUint32(30, 0, true); // BI_RGB
  view.setUint32(34, pixelArraySize, true);

  const out = new Uint8Array(buffer);
  for (let y = 0; y < h; y++) {
    const srcRow = h - 1 - y;
    const dstOffset = 54 + y * rowStride;
    for (let x = 0; x < w; x++) {
      const s = (srcRow * w + x) * 4;
      const d = dstOffset + x * 3;
      const a = data[s + 3] / 255;
      // Composite alpha onto white for 24-bit BMP
      out[d] = Math.round(data[s + 2] * a + 255 * (1 - a));
      out[d + 1] = Math.round(data[s + 1] * a + 255 * (1 - a));
      out[d + 2] = Math.round(data[s] * a + 255 * (1 - a));
    }
  }

  return new Blob([buffer], {type: 'image/bmp'});
}

// Valid PNG-wrapped Windows ICO encoder (supports 16, 32, 48, 64, 128, 256px)
export async function encodeCanvasToIco(canvas: HTMLCanvasElement, sizes: number[] = [32, 64, 128]): Promise<Blob> {
  const entries: Array<{size: number; pngBytes: Uint8Array}> = [];
  for (const s of sizes) {
    const tmp = document.createElement('canvas');
    try {
      tmp.width = s;
      tmp.height = s;
      const ctx = tmp.getContext('2d');
      if (!ctx) continue;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, s, s);
      const pngBlob = await canvasToBlob(tmp, 'image/png');
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
      entries.push({size: s, pngBytes});
    } finally {
      tmp.width = 0;
      tmp.height = 0;
    }
  }

  const headerSize = 6 + entries.length * 16;
  const totalPngSize = entries.reduce((acc, e) => acc + e.pngBytes.length, 0);
  const buffer = new ArrayBuffer(headerSize + totalPngSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, entries.length, true);

  let offset = headerSize;
  entries.forEach((entry, idx) => {
    const dirPos = 6 + idx * 16;
    view.setUint8(dirPos, entry.size >= 256 ? 0 : entry.size);
    view.setUint8(dirPos + 1, entry.size >= 256 ? 0 : entry.size);
    view.setUint8(dirPos + 2, 0);
    view.setUint8(dirPos + 3, 0);
    view.setUint16(dirPos + 4, 1, true);
    view.setUint16(dirPos + 6, 32, true);
    view.setUint32(dirPos + 8, entry.pngBytes.length, true);
    view.setUint32(dirPos + 12, offset, true);
    out.set(entry.pngBytes, offset);
    offset += entry.pngBytes.length;
  });

  return new Blob([buffer], {type: 'image/x-icon'});
}

// Single-image PDF export via pdf-lib
export async function encodeCanvasToPdf(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  const [{PDFDocument}, jpgBlob] = await Promise.all([
    import('pdf-lib'),
    canvasToBlob(canvas, 'image/jpeg', quality),
  ]);
  const jpgBytes = await jpgBlob.arrayBuffer();
  const pdfDoc = await PDFDocument.create();
  const jpgImage = await pdfDoc.embedJpg(jpgBytes);
  const page = pdfDoc.addPage([canvas.width, canvas.height]);
  page.drawImage(jpgImage, {
    x: 0,
    y: 0,
    width: canvas.width,
    height: canvas.height,
  });
  const pdfBytes = await pdfDoc.save();
  return new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'});
}

// Inject real DPI metadata into JPEG JFIF header (APP0)
export async function injectJpegDpi(blob: Blob, dpi: number): Promise<Blob> {
  if (dpi === 72 || dpi <= 0) return blob;
  const buf = new Uint8Array(await blob.arrayBuffer());
  // Check SOI + APP0 JFIF
  if (buf.length > 18 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff && buf[3] === 0xe0) {
    if (buf[6] === 0x4a && buf[7] === 0x46 && buf[8] === 0x49 && buf[9] === 0x46) {
      buf[13] = 1; // units = pixels per inch
      buf[14] = (dpi >> 8) & 0xff;
      buf[15] = dpi & 0xff;
      buf[16] = (dpi >> 8) & 0xff;
      buf[17] = dpi & 0xff;
    }
  }
  return new Blob([buf], {type: 'image/jpeg'});
}

export function isAvifEncodingSupported(): boolean {
  const c = document.createElement('canvas');
  try {
    c.width = 2;
    c.height = 2;
    return c.toDataURL('image/avif').startsWith('data:image/avif');
  } catch {
    return false;
  } finally {
    c.width = 0;
    c.height = 0;
  }
}

export async function encodeCanvasByFormat(
  canvas: HTMLCanvasElement,
  format: OutputFormat,
  qualityPercent: number,
  dpi = 96
): Promise<Blob> {
  const q = Math.min(1, Math.max(0.01, qualityPercent / 100));
  switch (format) {
    case 'image/jpeg': {
      const raw = await canvasToBlob(canvas, 'image/jpeg', q);
      return injectJpegDpi(raw, dpi);
    }
    case 'image/png':
      return canvasToBlob(canvas, 'image/png');
    case 'image/webp':
      return canvasToBlob(canvas, 'image/webp', q);
    case 'image/avif': {
      if (!isAvifEncodingSupported()) {
        throw new Error('AVIF encoding is not supported by this browser. Try WebP or JPG instead.');
      }
      return canvasToBlob(canvas, 'image/avif', q);
    }
    case 'image/bmp':
      return encodeCanvasToBmp(canvas);
    case 'image/x-icon':
      return encodeCanvasToIco(canvas);
    case 'application/pdf':
      return encodeCanvasToPdf(canvas, q);
    default:
      return canvasToBlob(canvas, 'image/png');
  }
}

export function getExtensionForFormat(format: OutputFormat): string {
  switch (format) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/avif':
      return 'avif';
    case 'image/bmp':
      return 'bmp';
    case 'image/x-icon':
      return 'ico';
    case 'application/pdf':
      return 'pdf';
  }
}
