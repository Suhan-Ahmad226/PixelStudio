import {describe, expect, it} from 'vitest';
import {
  sanitizeFilename,
  stripExtension,
  validateImageFile,
} from '../../src/engine/fileValidation';
import {formatBytes} from '../../src/engine/compressionEngine';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const WEBP_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

describe('fileValidation & helpers', () => {
  it('sanitizes unsafe filename characters and strips extensions', () => {
    expect(sanitizeFilename('my<>photo:test?.png')).toBe('my__photo_test_.png');
    expect(sanitizeFilename('   ')).toBe('bgpic-image');
    expect(stripExtension('portrait.final.webp')).toBe('portrait.final');
    expect(stripExtension('noext')).toBe('noext');
  });

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1024 * 1024)).toBe('1.00 MB');
  });

  it('accepts valid PNG, JPEG, and WebP magic signatures', async () => {
    const png = new File([PNG_BYTES], 'sample.png', {type: 'image/png'});
    const jpg = new File([JPEG_BYTES], 'photo.jpg', {type: 'image/jpeg'});
    const webp = new File([WEBP_BYTES], 'graphic.webp', {type: 'image/webp'});

    expect((await validateImageFile(png)).valid).toBe(true);
    expect((await validateImageFile(jpg)).valid).toBe(true);
    expect((await validateImageFile(webp)).valid).toBe(true);
  });

  it('rejects empty files and disguised non-image payloads', async () => {
    const empty = new File([], 'empty.png', {type: 'image/png'});
    const emptyRes = await validateImageFile(empty);
    expect(emptyRes.valid).toBe(false);
    expect(emptyRes.errorCode).toBe('FILE_EMPTY');

    const fake = new File([new TextEncoder().encode('<html>not an image</html>')], 'fake.png', {
      type: 'image/png',
    });
    const fakeRes = await validateImageFile(fake);
    expect(fakeRes.valid).toBe(false);
    expect(fakeRes.errorCode).toBe('CORRUPTED_SIGNATURE');
  });

  it('rejects PDF unless explicitly allowed', async () => {
    const pdf = new File([new TextEncoder().encode('%PDF-1.7 sample')], 'doc.pdf', {
      type: 'application/pdf',
    });
    expect((await validateImageFile(pdf, false)).valid).toBe(false);
    expect((await validateImageFile(pdf, true)).valid).toBe(true);
  });
});
