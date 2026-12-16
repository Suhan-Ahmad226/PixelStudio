export const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB guardrail
export const MAX_IMAGE_DIMENSION = 12000;

export interface FileValidationResult {
  valid: boolean;
  detectedMime: string;
  errorCode?:
    | 'FILE_EMPTY'
    | 'FILE_TOO_LARGE'
    | 'UNSUPPORTED_FORMAT'
    | 'CORRUPTED_SIGNATURE'
    | 'UNSAFE_SVG';
  errorMessage?: string;
}

const SUPPORTED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'avif',
  'bmp',
  'gif',
  'tiff',
  'tif',
  'ico',
  'svg',
  'heic',
  'heif',
  'pdf',
]);

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, '-')
    .replace(/\.+$/g, '')
    .trim();
  return cleaned || 'pixel-studio-image';
}

export function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '') || 'pixel-studio-image';
}

export function sanitizeSvgContent(svgText: string): {safe: boolean; sanitized: string; reason?: string} {
  if (!/<svg[\s>]/i.test(svgText)) {
    return {safe: false, sanitized: '', reason: 'Invalid SVG root element.'};
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    return {safe: false, sanitized: '', reason: 'Malformed SVG markup.'};
  }
  const blockedTags = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'link', 'meta'];
  for (const tag of blockedTags) {
    doc.querySelectorAll(tag).forEach((el) => el.remove());
  }
  const allElements = doc.querySelectorAll('*');
  allElements.forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'xlink:href' || name === 'src') && (val.startsWith('javascript:') || val.startsWith('data:text/html'))) {
        el.removeAttribute(attr.name);
      }
    }
  });
  const serializer = new XMLSerializer();
  return {safe: true, sanitized: serializer.serializeToString(doc.documentElement)};
}

function matchBytes(bytes: Uint8Array, offset: number, sig: number[]): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

export async function validateImageFile(file: File, allowPdf = false): Promise<FileValidationResult> {
  if (!file || file.size === 0) {
    return {valid: false, detectedMime: '', errorCode: 'FILE_EMPTY', errorMessage: 'The selected file is empty.'};
  }
  if (file.size > MAX_FILE_BYTES) {
    return {
      valid: false,
      detectedMime: file.type,
      errorCode: 'FILE_TOO_LARGE',
      errorMessage: `File exceeds the ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB browser memory safety limit.`,
    };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const headerBuf = await file.slice(0, 64).arrayBuffer();
  const bytes = new Uint8Array(headerBuf);

  // Magic-byte signature detection
  let detectedMime = file.type || '';
  if (matchBytes(bytes, 0, [0xff, 0xd8, 0xff])) detectedMime = 'image/jpeg';
  else if (matchBytes(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) detectedMime = 'image/png';
  else if (matchBytes(bytes, 0, [0x47, 0x49, 0x46, 0x38])) detectedMime = 'image/gif';
  else if (matchBytes(bytes, 0, [0x42, 0x4d])) detectedMime = 'image/bmp';
  else if (matchBytes(bytes, 0, [0x00, 0x00, 0x01, 0x00])) detectedMime = 'image/x-icon';
  else if (matchBytes(bytes, 0, [0x49, 0x49, 0x2a, 0x00]) || matchBytes(bytes, 0, [0x4d, 0x4d, 0x00, 0x2a])) detectedMime = 'image/tiff';
  else if (matchBytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) && matchBytes(bytes, 8, [0x57, 0x45, 0x42, 0x50])) detectedMime = 'image/webp';
  else if (matchBytes(bytes, 0, [0x25, 0x50, 0x44, 0x46])) detectedMime = 'application/pdf';
  else if (matchBytes(bytes, 4, [0x66, 0x74, 0x79, 0x70])) {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    if (brand === 'avif' || brand === 'avis') detectedMime = 'image/avif';
    else if (['heic', 'heix', 'hevc', 'mif1'].includes(brand)) detectedMime = 'image/heic';
  } else {
    const headText = new TextDecoder().decode(bytes).trim().toLowerCase();
    if (headText.startsWith('<svg') || headText.startsWith('<?xml') || ext === 'svg') {
      detectedMime = 'image/svg+xml';
    }
  }

  if (detectedMime === 'application/pdf' && !allowPdf) {
    return {
      valid: false,
      detectedMime,
      errorCode: 'UNSUPPORTED_FORMAT',
      errorMessage: 'PDF files can be processed in the PDF to Image tool.',
    };
  }

  const isSupportedMime =
    detectedMime.startsWith('image/') || (allowPdf && detectedMime === 'application/pdf') || SUPPORTED_EXTENSIONS.has(ext);

  if (!isSupportedMime) {
    return {
      valid: false,
      detectedMime,
      errorCode: 'UNSUPPORTED_FORMAT',
      errorMessage: `Unsupported file format (${ext || file.type || 'unknown'}). Please upload JPG, PNG, WebP, AVIF, GIF, BMP, ICO, or SVG.`,
    };
  }

  return {valid: true, detectedMime};
}
