const OCR_API_ENDPOINT = ((import.meta as ImportMeta & {env: Record<string, string | undefined>}).env.VITE_OCR_API_ENDPOINT || '').trim().replace(/\/+$/, '');

export async function recognizeEnglishHandwritingRemote(
  source: HTMLCanvasElement,
  signal?: AbortSignal
): Promise<string> {
  if (!OCR_API_ENDPOINT) {
    throw new Error('English handwriting OCR server is not configured. Set VITE_OCR_API_ENDPOINT or use local Tesseract.');
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    source.toBlob((value) => value ? resolve(value) : reject(new Error('Unable to encode the OCR page.')), 'image/png');
  });
  const form = new FormData();
  form.append('file', blob, 'handwriting-page.png');
  const response = await fetch(`${OCR_API_ENDPOINT}/v1/ocr/handwriting`, {
    method: 'POST',
    body: form,
    signal,
    headers: {Accept: 'application/json'},
    cache: 'no-store',
  });
  if (!response.ok) {
    let detail = 'Remote handwriting OCR failed.';
    try {
      const payload = await response.json() as {detail?: string};
      if (payload.detail) detail = payload.detail;
    } catch { /* use safe generic message */ }
    throw new Error(detail);
  }
  const payload = await response.json() as {text?: string; model?: string; language?: string};
  if (typeof payload.text !== 'string') throw new Error('OCR server returned an invalid response.');
  return payload.text;
}
