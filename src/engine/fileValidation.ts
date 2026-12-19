export const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB guardrail
export const MAX_IMAGE_DIMENSION = 12000;
export const MAX_IMAGE_PIXELS = 32_000_000;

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
    .trim()
    .replace(/\s+/g, '-')
    .replace(/\.+$/g, '')
    .trim();
  return cleaned || 'bgpic-image';
}

export function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '') || 'bgpic-image';
}

/**
 * Sanitizes SVG using a restrictive policy before it is ever decoded or previewed.
 * Active content, embedded documents/media, CSS and non-fragment resource references
 * are removed. Internal fragment references (for example, url(#gradient)) remain.
 */
export function sanitizeSvgContent(svgText: string): {safe: boolean; sanitized: string; reason?: string} {
  if (!svgText || /<!DOCTYPE|<!ENTITY/i.test(svgText)) {
    return {safe: false, sanitized: '', reason: 'SVG document types and entities are not allowed.'};
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const root = doc.documentElement;

  if (
    !root ||
    root.localName.toLowerCase() !== 'svg' ||
    root.namespaceURI !== 'http://www.w3.org/2000/svg' ||
    doc.querySelector('parsererror')
  ) {
    return {safe: false, sanitized: '', reason: 'Invalid or malformed SVG document.'};
  }

  // These elements can execute code, embed active documents, load remote resources,
  // or change the document after sanitization.
  const blockedTags = [
    'script',
    'foreignObject',
    'iframe',
    'object',
    'embed',
    'link',
    'meta',
    'style',
    'image',
    'feImage',
    'audio',
    'video',
    'animate',
    'animateMotion',
    'animateTransform',
    'set',
  ];
  for (const tag of blockedTags) {
    doc.querySelectorAll(tag).forEach((element) => element.remove());
  }

  doc.querySelectorAll('*').forEach((element) => {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();

      // Remove event handlers, inline CSS, XML base overrides and active URL attributes.
      if (
        name.startsWith('on') ||
        name === 'style' ||
        name === 'xml:base' ||
        name === 'src' ||
        name === 'formaction'
      ) {
        element.removeAttribute(attribute.name);
        continue;
      }

      if (name === 'href' || name === 'xlink:href') {
        // Only same-document references are retained. Data URLs and remote URLs are rejected.
        if (!value.startsWith('#')) element.removeAttribute(attribute.name);
        continue;
      }

      // SVG presentation attributes may contain CSS url(). Keep only local fragment URLs.
      const urlPattern = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
      let match: RegExpExecArray | null;
      while ((match = urlPattern.exec(value)) !== null) {
        if (!match[2].trim().startsWith('#')) {
          element.removeAttribute(attribute.name);
          break;
        }
      }

      if (/javascript\s*:|vbscript\s*:|data\s*:\s*text\/html/i.test(value)) {
        element.removeAttribute(attribute.name);
      }
    }
  });

  return {
    safe: true,
    sanitized: new XMLSerializer().serializeToString(root),
  };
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

  const hasDot = file.name.includes('.');
  const ext = hasDot ? file.name.split('.').pop()?.toLowerCase() ?? '' : '';
  const headerBuf = await file.slice(0, 1024).arrayBuffer();
  const bytes = new Uint8Array(headerBuf);

  // Detect the actual format from its signature instead of trusting the filename.
  let detectedMime = '';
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
    else if (['heic', 'heix', 'hevc', 'hevx', 'hevm', 'heim', 'heis', 'heif', 'mif1', 'msf1'].includes(brand)) detectedMime = 'image/heic';
  } else {
    const headText = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '').trim().toLowerCase();
    if (headText.includes('<svg') || headText.startsWith('<?xml')) detectedMime = 'image/svg+xml';
  }

  // HEIC/HEIF containers can use different compatible brands.
  if (!detectedMime && ['heic', 'heif'].includes(ext) && /image\/(heic|heif)/i.test(file.type)) {
    detectedMime = 'image/heic';
  }

  if (!detectedMime) {
    return {
      valid: false,
      detectedMime: file.type || '',
      errorCode: 'CORRUPTED_SIGNATURE',
      errorMessage: 'The file content does not match a supported image format. Please choose a valid image file.',
    };
  }

  if (detectedMime === 'application/pdf' && !allowPdf) {
    return {
      valid: false,
      detectedMime,
      errorCode: 'UNSUPPORTED_FORMAT',
      errorMessage: 'PDF files can be processed in the PDF to Image tool.',
    };
  }

  if (detectedMime === 'application/pdf' && allowPdf) return {valid: true, detectedMime};

  if (!detectedMime.startsWith('image/') || (ext && !SUPPORTED_EXTENSIONS.has(ext))) {
    return {
      valid: false,
      detectedMime,
      errorCode: 'UNSUPPORTED_FORMAT',
      errorMessage: `Unsupported or mismatched file format (${ext || file.type || 'unknown'}). Please upload a supported image file.`,
    };
  }

  return {valid: true, detectedMime};
}
