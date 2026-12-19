import {describe, expect, it} from 'vitest';
import {languageForDetectedScript} from '../../src/engine/ocrPipeline';

describe('OCR script-to-language mapping', () => {
  it.each([
    ['Bengali', 'ben'],
    ['Arabic', 'ara'],
    ['Latin', 'eng'],
    ['Devanagari', 'hin'],
    ['Cyrillic', 'rus'],
    ['Han', 'chi_sim'],
    ['Japanese', 'jpn'],
    ['Korean', 'kor'],
    ['Tamil', 'tam'],
    ['Telugu', 'tel'],
    ['Thai', 'tha'],
  ])('maps %s to %s', (script, language) => {
    expect(languageForDetectedScript(script)).toBe(language);
  });

  it('uses English as a safe fallback for unknown scripts', () => {
    expect(languageForDetectedScript('Unknown')).toBe('eng');
    expect(languageForDetectedScript(undefined)).toBe('eng');
  });
});
