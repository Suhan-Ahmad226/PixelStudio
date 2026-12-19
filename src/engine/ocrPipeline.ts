/**
 * Privacy-first PDF OCR helpers.
 *
 * PDF bytes are read locally in the browser. Pages are rendered one at a time,
 * OCR is awaited before the next page is rendered, and temporary canvases are
 * released immediately. Searchable PDF text layers are reused without OCR.
 */
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const OCR_LANGUAGE_OPTIONS = [
  {code: 'eng', label: 'English'},
  {code: 'ben', label: 'Bengali / বাংলা'},
  {code: 'eng+ben', label: 'English + Bengali'},
  {code: 'ara', label: 'Arabic'},
  {code: 'chi_sim', label: 'Chinese Simplified'},
  {code: 'chi_tra', label: 'Chinese Traditional'},
  {code: 'deu', label: 'German'},
  {code: 'fra', label: 'French'},
  {code: 'hin', label: 'Hindi'},
  {code: 'ind', label: 'Indonesian'},
  {code: 'ita', label: 'Italian'},
  {code: 'jpn', label: 'Japanese'},
  {code: 'kor', label: 'Korean'},
  {code: 'nld', label: 'Dutch'},
  {code: 'nep', label: 'Nepali'},
  {code: 'pol', label: 'Polish'},
  {code: 'por', label: 'Portuguese'},
  {code: 'rus', label: 'Russian'},
  {code: 'spa', label: 'Spanish'},
  {code: 'tam', label: 'Tamil'},
  {code: 'tel', label: 'Telugu'},
  {code: 'tha', label: 'Thai'},
  {code: 'tur', label: 'Turkish'},
  {code: 'urd', label: 'Urdu'},
  {code: 'vie', label: 'Vietnamese'},
] as const;

export type PdfPageRecognizer = (
  source: HTMLCanvasElement,
  pageNumber: number,
  totalPages: number
) => Promise<string>;

const MAX_PDF_PAGES = 100;
const MAX_RENDER_DIMENSION = 2400;
const PDF_RENDER_SCALE = 1.6;

export async function recognizePdfFile(
  file: File,
  recognizePage: PdfPageRecognizer,
  onStatus?: (status: string) => void
): Promise<string> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Please select a valid PDF document.');
  }
  if (file.size === 0 || file.size > 50 * 1024 * 1024) {
    throw new Error('PDF must be non-empty and no larger than 50 MB.');
  }

  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({
    data: bytes,
    useSystemFonts: true,
    stopAtErrors: true,
  });

  const pdfDocument = await loadingTask.promise;
  try {
    if (pdfDocument.numPages > MAX_PDF_PAGES) {
      throw new Error(`PDF contains ${pdfDocument.numPages} pages. The browser limit is ${MAX_PDF_PAGES} pages per run.`);
    }

    const pageResults: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber++) {
      onStatus?.(`Reading PDF page ${pageNumber} of ${pdfDocument.numPages}`);
      const page = await pdfDocument.getPage(pageNumber);
      try {
        const textContent = await page.getTextContent();
        const existingText = textContent.items
          .map((item) => ('str' in item ? item.str : ''))
          .filter(Boolean)
          .join(' ')
          .trim();

        // Reuse a genuine embedded text layer. Scanned/image-only pages fall through to OCR.
        if (existingText.length >= 20) {
          pageResults.push(`--- Page ${pageNumber} ---\n${existingText}`);
          continue;
        }

        const baseViewport = page.getViewport({scale: 1});
        const scale = Math.min(
          PDF_RENDER_SCALE,
          MAX_RENDER_DIMENSION / Math.max(baseViewport.width, baseViewport.height)
        );
        const viewport = page.getViewport({scale: Math.max(0.5, scale)});
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        const context = canvas.getContext('2d', {alpha: false});
        if (!context) throw new Error('Unable to create a PDF rendering canvas.');

        try {
          await page.render({canvas, canvasContext: context, viewport}).promise;
          const recognized = await recognizePage(canvas, pageNumber, pdfDocument.numPages);
          pageResults.push(`--- Page ${pageNumber} ---\n${recognized.trim()}`);
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
      } finally {
        page.cleanup();
      }
    }
    return pageResults.join('\n\n');
  } finally {
    await loadingTask.destroy();
  }
}


/** Map Tesseract OSD script names to a reasonable default traineddata code. */
export function languageForDetectedScript(script: string | undefined): string {
  const normalized = (script || '').trim().toLowerCase();
  const scriptMap: Record<string, string> = {
    latin: 'eng',
    bengali: 'ben',
    arabic: 'ara',
    cyrillic: 'rus',
    devanagari: 'hin',
    han: 'chi_sim',
    japanese: 'jpn',
    korean: 'kor',
    tamil: 'tam',
    telugu: 'tel',
    thai: 'tha',
  };
  return scriptMap[normalized] || 'eng';
}

/**
 * Best-effort script detection using Tesseract's optional legacy OSD runtime.
 * OSD detects scripts, not exact languages. Ambiguous scripts use a documented
 * fallback and users can always select a language manually.
 */
export async function detectOcrLanguage(source: HTMLCanvasElement): Promise<{language: string; script: string}> {
  const {createWorker} = await import('tesseract.js');
  const worker = await createWorker('osd', 1, {legacyCore: true, legacyLang: true});
  try {
    const result = await worker.detect(source);
    const script = typeof result.data.script === 'string' ? result.data.script : '';
    return {language: languageForDetectedScript(script), script: script || 'Unknown'};
  } finally {
    await worker.terminate();
  }
}
