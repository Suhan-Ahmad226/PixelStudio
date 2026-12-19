# PixelStudio OCR Architecture and Production Gates

## Current implementation in this branch

- Browser-first Tesseract.js OCR for image inputs.
- Bengali (ben) and mixed Bengali-English (eng+ben) options.
- Additional selectable Tesseract traineddata codes. A language is usable only when its traineddata can be downloaded and loaded by Tesseract.js.
- Local PDF processing using PDF.js. Pages with a usable embedded text layer are extracted directly; image-only pages are rendered one at a time and passed to the same local OCR worker.
- PDF safety limits: 50 MB per file and 100 pages per run.
- A selectable handwriting-oriented Tesseract page segmentation mode. This is a segmentation preset, not a handwriting-trained neural model. Do not advertise it as full handwriting recognition.
- OCR runs in the browser and uploaded files are not sent to a PixelStudio OCR server by this implementation.

## Model roadmap and honest support boundaries

| Capability | Current branch | Production gate |
|---|---|---|
| Printed English | Tesseract.js | Benchmark CER/WER on representative scans |
| Printed Bengali | Tesseract ben | Validate conjuncts, vowel signs, mixed scripts and noisy scans |
| Other scripts | Selectable Tesseract language data | Verify traineddata availability and quality per language |
| Searchable PDF | Existing PDF text layer extraction | Validate reading order and malformed text layers |
| Scanned PDF | PDF.js page rendering + Tesseract | Test large PDFs, memory and page rotation |
| Handwriting | Tesseract segmentation preset only | Integrate and benchmark a script-specific handwriting model |
| PaddleOCR / PP-OCR | Not wired into browser UI | Add a separately hosted/packaged inference adapter after model and checkpoint license review |
| PaddleOCR-VL | Not wired into browser UI | Requires a capable model runtime and memory/hosting budget |

## Why all-language and handwriting claims are conditional

OCR language support depends on the actual traineddata/checkpoint, not only the engine name. Tesseract language codes are exposed as selectable options, but first-use downloads require network access and some scripts may not have acceptable accuracy. Bengali handwriting requires a Bengali handwriting-specific checkpoint and a consent-cleared evaluation dataset. A page segmentation mode does not turn a printed-text model into a handwriting model.

## Privacy

- PDF bytes are read in browser memory.
- Scanned PDF pages are rendered sequentially; each temporary canvas is zeroed after recognition.
- No OCR upload endpoint or permanent document storage is introduced.
- Browser model/language downloads are fetched from their configured upstream sources; disclose this in the privacy notice.

## Production acceptance checklist

1. Run npm ci, npm run typecheck, npm test, and npm run build.
2. Test real Bengali printed scans with a held-out ground-truth dataset and report CER/WER.
3. Test Bengali handwriting separately; do not merge printed and handwritten scores.
4. Test every advertised language code on clean, noisy, rotated and low-resolution samples.
5. Test scanned and searchable PDFs, 100-page boundary, encrypted/corrupt files and cancellation.
6. Test Android Chrome, iOS Safari, Windows Chrome/Firefox and macOS Safari.
7. Confirm model/traineddata licenses and third-party notices for the exact artifacts distributed.
8. Verify production deployment, CSP, worker asset URLs and offline/online fallback behavior.

## Important limitation

This branch adds working local PDF OCR and broader Tesseract language selection. It does not yet deliver universal handwriting recognition, PaddleOCR/PP-OCRv6, PaddleOCR-VL, a multilingual model router, or measured maximum-accuracy claims. Those require model artifacts, license review, hardware benchmarks and additional integration work.


## Optional handwriting engine

- English handwriting: an optional remote TrOCR endpoint is available at `POST /v1/ocr/handwriting`. It uses `microsoft/trocr-small-handwritten` (MIT model card), has a separate optional CPU requirements file, validates image bytes and dimensions, rate-limits requests, and processes uploads in memory.
- Bengali handwriting: not supported by this English-only TrOCR checkpoint. A Bengali handwriting model must be independently selected, licensed and benchmarked before it can be enabled.
- Remote OCR is disabled unless `VITE_OCR_API_ENDPOINT` is configured. The UI requires explicit consent before sending any image or rendered PDF page to that endpoint.
- PaddleOCR PP-OCRv6 is not enabled for Bengali: its official 50-language list excludes Bengali. It can be considered as a separately hosted route for its supported languages only after model/runtime QA.
