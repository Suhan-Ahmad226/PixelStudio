import {describe, expect, it} from 'vitest';
import {OCR_LANGUAGE_OPTIONS, recognizePdfFile} from '../../src/engine/ocrPipeline';

describe('OCR language registry', () => {
  it('includes Bengali and mixed Bengali-English recognition', () => {
    expect(OCR_LANGUAGE_OPTIONS.some((item) => item.code === 'ben')).toBe(true);
    expect(OCR_LANGUAGE_OPTIONS.some((item) => item.code === 'eng+ben')).toBe(true);
  });

  it('contains unique language codes', () => {
    const codes = OCR_LANGUAGE_OPTIONS.map((item) => item.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('provides a label for every configured traineddata code', () => {
    for (const item of OCR_LANGUAGE_OPTIONS) {
      expect(item.label.length).toBeGreaterThan(0);
      expect(item.code).toMatch(/^[a-z_+]+$/);
    }
  });
});


describe('PDF input validation', () => {
  it('rejects non-PDF files before loading the PDF runtime', async () => {
    const invalid = new File(['not a pdf'], 'notes.txt', {type: 'text/plain'});
    await expect(recognizePdfFile(invalid, async () => '')).rejects.toThrow('valid PDF');
  });

  it('rejects oversized PDFs before reading their bytes', async () => {
    const oversized = {
      name: 'large.pdf',
      type: 'application/pdf',
      size: 50 * 1024 * 1024 + 1,
    } as File;
    await expect(recognizePdfFile(oversized, async () => '')).rejects.toThrow('50 MB');
  });
});
