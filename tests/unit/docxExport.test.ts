import {describe, expect, it} from 'vitest';
import JSZip from 'jszip';
import {createOcrDocx} from '../../src/engine/docxExport';

describe('DOCX OCR export', () => {
  it('creates a valid OOXML archive and preserves Bengali Unicode', async () => {
    const blob = await createOcrDocx('বাংলা OCR text\nSecond line', 'পরীক্ষার ফল');
    const zip = await JSZip.loadAsync(blob);
    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).toContain('বাংলা OCR text');
    expect(documentXml).toContain('Second line');
    expect(documentXml).toContain('পরীক্ষার ফল');
  });

  it('escapes XML metacharacters from OCR text', async () => {
    const blob = await createOcrDocx('A & B < C > D');
    const zip = await JSZip.loadAsync(blob);
    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).toContain('A &amp; B &lt; C &gt; D');
  });
});
