import React, {useEffect, useRef, useState} from 'react';
import JSZip from 'jszip';
import {PDFDocument} from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {ArrowDown, ArrowUp, Download, FileText, Trash2, Upload} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {formatBytes} from '../engine/compressionEngine';
import {decodeImageFile, releaseDecodedImage} from '../engine/imageDecoder';
import {canvasToBlob} from '../engine/encoders';
import {MAX_FILE_BYTES} from '../engine/fileValidation';
import {saveHistoryRecord} from '../engine/historyDb';
import {LazyImage} from '../components/LoadingPrimitives';

const MAX_PDF_IMAGE_COUNT = 30;
const MAX_PDF_INPUT_BYTES = 100 * 1024 * 1024;
const MAX_PDF_PAGE_PIXELS = 16_000_000;
const MAX_PDF_OUTPUT_BYTES = 100 * 1024 * 1024;

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfSourceImg {
  id: string;
  file: File;
  previewUrl: string;
}

interface ExtractedPdfPage {
  pageNumber: number;
  previewUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

export const PdfToolsPage: React.FC<{initialMode: 'img-to-pdf' | 'pdf-to-img'}> = ({initialMode}) => {
  const {navigate, privacyMode} = useStudio();
  const [mode, setMode] = useState<'img-to-pdf' | 'pdf-to-img'>(initialMode);

  // Image to PDF state
  const [imgList, setImgList] = useState<PdfSourceImg[]>([]);
  const imgListRef = useRef<PdfSourceImg[]>([]);
  imgListRef.current = imgList;
  const [pageSize, setPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [margin, setMargin] = useState(24);
  const [isBuildingPdf, setIsBuildingPdf] = useState(false);

  // PDF to Image state
  const [pdfName, setPdfName] = useState('');
  const [pages, setPages] = useState<ExtractedPdfPage[]>([]);
  const [extractScale, setExtractScale] = useState(2);
  const [extractFormat, setExtractFormat] = useState<'image/png' | 'image/jpeg'>('image/png');
  const [extractProgress, setExtractProgress] = useState<{current: number; total: number} | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMountedRef = useRef(true);
  const extractRunIdRef = useRef(0);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      extractRunIdRef.current++;
      imgListRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  useEffect(() => {
    const previewUrls = pages.map((page) => page.previewUrl);
    return () => previewUrls.forEach((url) => URL.revokeObjectURL(url));
  }, [pages]);

  const addImages = (files: FileList | File[]) => {
    if (isBuildingPdf) {
      setError('Wait for the current PDF export to finish before changing the image list.');
      return;
    }
    const candidates = Array.from(files).filter(
      (file) =>
        (file.type.startsWith('image/') ||
          /\.(jpe?g|png|webp|avif|gif|bmp|ico|svg|heic|heif|tiff?)$/i.test(file.name)) &&
        file.size > 0 &&
        file.size <= MAX_FILE_BYTES
    );
    const currentBytes = imgList.reduce((sum, item) => sum + item.file.size, 0);
    let remainingBytes = Math.max(0, MAX_PDF_INPUT_BYTES - currentBytes);
    const remainingSlots = Math.max(0, MAX_PDF_IMAGE_COUNT - imgList.length);
    const accepted: File[] = [];

    for (const file of candidates) {
      if (accepted.length >= remainingSlots || file.size > remainingBytes) continue;
      accepted.push(file);
      remainingBytes -= file.size;
    }

    const rejectedCount = Array.from(files).length - accepted.length;
    if (rejectedCount > 0) {
      setError(`Added ${accepted.length} image(s). ${rejectedCount} file(s) skipped. The limit is ${MAX_PDF_IMAGE_COUNT} images and ${Math.round(MAX_PDF_INPUT_BYTES / (1024 * 1024))} MB total input; each file must be under 50 MB.`);
    } else {
      setError(null);
    }

    if (accepted.length) {
      setImgList((prev) => [
        ...prev,
        ...accepted.map((file) => ({
          id: crypto.randomUUID(),
          file,
          previewUrl: URL.createObjectURL(file),
        })),
      ]);
    }
  };

  const moveImg = (idx: number, dir: -1 | 1) => {
    setImgList((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const buildPdf = async () => {
    if (imgList.length === 0) return;
    setError(null);
    setIsBuildingPdf(true);
    try {
      const pdfDoc = await PDFDocument.create();
      for (const item of imgList) {
        const decoded = await decodeImageFile(item.file);
        try {
          const c = document.createElement('canvas');
          c.width = decoded.width;
          c.height = decoded.height;
          let jpgBlob: Blob;
          try {
            const ctx = c.getContext('2d');
            if (!ctx) throw new Error('Canvas context unavailable while creating the PDF.');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(decoded.imageElement, 0, 0);
            jpgBlob = await canvasToBlob(c, 'image/jpeg', 0.9);
          } finally {
            c.width = 0;
            c.height = 0;
          }
          const jpgBytes = await jpgBlob.arrayBuffer();
          const embedded = await pdfDoc.embedJpg(jpgBytes);

          let pw = decoded.width;
          let ph = decoded.height;
          if (pageSize === 'a4') {
            pw = 595.28;
            ph = 841.89;
          } else if (pageSize === 'letter') {
            pw = 612;
            ph = 792;
          }

          const page = pdfDoc.addPage([pw, ph]);
          const availW = Math.max(40, pw - (pageSize === 'fit' ? 0 : margin * 2));
          const availH = Math.max(40, ph - (pageSize === 'fit' ? 0 : margin * 2));
          const scale = Math.min(availW / decoded.width, availH / decoded.height);
          const drawW = decoded.width * scale;
          const drawH = decoded.height * scale;

          page.drawImage(embedded, {
            x: (pw - drawW) / 2,
            y: (ph - drawH) / 2,
            width: drawW,
            height: drawH,
          });
        } finally {
          releaseDecodedImage(decoded);
        }
      }

      const bytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(bytes)], {type: 'application/pdf'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bgpic-${imgList.length}-pages.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      await saveHistoryRecord(
        {
          tool: 'image-to-pdf',
          originalName: `${imgList.length} images`,
          originalSize: imgList.reduce((acc, x) => acc + x.file.size, 0),
          outputSize: blob.size,
          width: 595,
          height: 842,
          format: 'application/pdf',
          outputBlob: blob,
        },
        privacyMode
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create PDF.');
    } finally {
      setIsBuildingPdf(false);
    }
  };

  const handleExtractPdf = async (file: File) => {
    const runId = ++extractRunIdRef.current;
    setError(null);
    setPages([]);
    setPdfName(file.name);
    setExtractProgress({current: 0, total: 1});
    const extracted: ExtractedPdfPage[] = [];
    try {
      if (file.size > MAX_FILE_BYTES) {
        throw new Error('PDF exceeds the 50 MB browser memory safety limit.');
      }
      const arrayBuffer = await file.arrayBuffer();
      if (!isMountedRef.current || extractRunIdRef.current !== runId) return;
      const loadingTask = pdfjsLib.getDocument({data: arrayBuffer});
      const pdf = await loadingTask.promise;
      let accumulatedOutputBytes = 0;
      try {
        const total = Math.min(pdf.numPages, 30); // Browser safety cap
        if (pdf.numPages > total && isMountedRef.current && extractRunIdRef.current === runId) {
          setError(`This PDF contains ${pdf.numPages} pages. For browser stability, only the first ${total} pages will be exported.`);
        }

        for (let i = 1; i <= total; i++) {
          if (!isMountedRef.current || extractRunIdRef.current !== runId) break;
          setExtractProgress({current: i, total});
          const page = await pdf.getPage(i);
          const baseViewport = page.getViewport({scale: 1});
          const requestedPixels = baseViewport.width * baseViewport.height * extractScale * extractScale;
          const safeScale = requestedPixels > MAX_PDF_PAGE_PIXELS
            ? extractScale * Math.sqrt(MAX_PDF_PAGE_PIXELS / requestedPixels)
            : extractScale;
          const viewport = page.getViewport({scale: safeScale});
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            canvas.width = 0;
            canvas.height = 0;
            page.cleanup();
            continue;
          }

          try {
            if (extractFormat === 'image/jpeg') {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
            await page.render({canvasContext: ctx, viewport, canvas}).promise;
            const blob = await canvasToBlob(canvas, extractFormat, 0.92);
            if (accumulatedOutputBytes + blob.size > MAX_PDF_OUTPUT_BYTES) {
              throw new Error('PDF extraction reached the 100 MB output limit. Download fewer pages or choose a lower render scale.');
            }
            accumulatedOutputBytes += blob.size;
            extracted.push({
              pageNumber: i,
              previewUrl: URL.createObjectURL(blob),
              blob,
              width: canvas.width,
              height: canvas.height,
            });
          } finally {
            canvas.width = 0;
            canvas.height = 0;
            page.cleanup();
          }
        }
        if (isMountedRef.current && extractRunIdRef.current === runId) {
          setPages(extracted);
        } else {
          extracted.forEach((page) => URL.revokeObjectURL(page.previewUrl));
        }
      } finally {
        try {
          await loadingTask.destroy();
        } catch {
          // The rendered page Blobs remain usable if PDF.js cleanup fails.
        }
      }
    } catch (err) {
      extracted.forEach((page) => URL.revokeObjectURL(page.previewUrl));
      if (isMountedRef.current && extractRunIdRef.current === runId) {
        setError(err instanceof Error ? err.message : 'Failed to parse PDF document.');
      }
    } finally {
      if (isMountedRef.current && extractRunIdRef.current === runId) {
        setExtractProgress(null);
      }
    }
  };

  const downloadAllPagesZip = async () => {
    if (pages.length === 0 || isZipping) return;
    setIsZipping(true);
    setError(null);
    try {
      const zip = new JSZip();
      const ext = extractFormat === 'image/png' ? 'png' : 'jpg';
      pages.forEach((p) => {
        zip.file(`page-${p.pageNumber}.${ext}`, p.blob);
      });
      const zipBlob = await zip.generateAsync({type: 'blob'});
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${pdfName.replace(/\.pdf$/i, '') || 'pdf'}-pages.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build ZIP archive.');
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {mode === 'img-to-pdf' ? 'Image to PDF Converter' : 'PDF to JPG & PNG Converter'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'img-to-pdf'
              ? 'Combine JPG, PNG, and WebP images into a clean PDF document locally in your browser.'
              : 'Render PDF pages into crisp PNG or JPG images locally in your browser.'}
          </p>
        </div>

        <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => {
              setMode('img-to-pdf');
              navigate('/tools/image-to-pdf');
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
              mode === 'img-to-pdf'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Image to PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pdf-to-img');
              navigate('/tools/pdf-to-jpg');
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
              mode === 'pdf-to-img'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            PDF to Image
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {mode === 'img-to-pdf' ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.length) addImages(e.dataTransfer.files);
              }}
              className="block cursor-pointer rounded-lg border-2 border-dashed border-slate-300 p-5 text-center hover:border-blue-500 dark:border-slate-700"
            >
              <Upload className="mx-auto h-6 w-6 text-blue-700 dark:text-blue-400" />
              <span className="mt-2 block text-xs font-semibold text-slate-900 dark:text-white">
                Add or Drop Images to PDF
              </span>
              <input
                type="file"
                multiple
                accept="image/*"
                disabled={isBuildingPdf || imgList.length >= MAX_PDF_IMAGE_COUNT}
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) addImages(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Page Size
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter' | 'fit')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="a4">A4 Portrait</option>
                <option value="letter">US Letter</option>
                <option value="fit">Match Original Image Dimensions</option>
              </select>
            </label>

            {pageSize !== 'fit' && (
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Page Margin ({margin} pt)
                <input
                  type="range"
                  min={0}
                  max={72}
                  value={margin}
                  onChange={(e) => setMargin(Number(e.target.value))}
                  className="mt-1 w-full accent-blue-600"
                />
              </label>
            )}

            <button
              type="button"
              disabled={imgList.length === 0 || isBuildingPdf}
              onClick={buildPdf}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600"
            >
              <FileText className="h-4 w-4" />
              {isBuildingPdf ? 'Generating PDF...' : `Create & Download PDF (${imgList.length})`}
            </button>
            {imgList.length > 0 && (
              <button
                type="button"
                disabled={isBuildingPdf}
                onClick={() => {
                  imgList.forEach((item) => URL.revokeObjectURL(item.previewUrl));
                  setImgList([]);
                }}
                className="w-full rounded-lg border border-slate-300 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Clear All ({imgList.length})
              </button>
            )}
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.length) addImages(e.dataTransfer.files);
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-8"
          >
            {imgList.length === 0 ? (
              <div className="flex h-56 items-center justify-center text-sm text-slate-500">
                Drop or add one or more images to arrange pages and build a PDF.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {imgList.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <LazyImage
                      src={item.previewUrl}
                      alt={item.file.name}
                      wrapperClassName="h-32 w-full rounded"
                      className="h-full w-full object-cover"
                    />
                    <div className="mt-2 flex items-center justify-between gap-1 text-xs">
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                        {idx + 1}. {item.file.name}
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button type="button" disabled={isBuildingPdf} aria-label={`Move ${item.file.name} up`} onClick={() => moveImg(idx, -1)} className="p-1 hover:text-blue-600 disabled:opacity-40">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" disabled={isBuildingPdf} aria-label={`Move ${item.file.name} down`} onClick={() => moveImg(idx, 1)} className="p-1 hover:text-blue-600 disabled:opacity-40">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBuildingPdf}
                          aria-label={`Remove ${item.file.name}`}
                          onClick={() => {
                            URL.revokeObjectURL(item.previewUrl);
                            setImgList((p) => p.filter((x) => x.id !== item.id));
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600">
              <Upload className="h-4 w-4" />
              {extractProgress
                ? `Rendering page ${extractProgress.current}/${extractProgress.total}...`
                : 'Choose PDF File'}
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={Boolean(extractProgress)}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleExtractPdf(f);
                  e.target.value = '';
                }}
              />
            </label>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2">
                Scale
                <select
                  value={extractScale}
                  onChange={(e) => setExtractScale(Number(e.target.value))}
                  className="rounded-md border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value={1}>1× (72 DPI)</option>
                  <option value={2}>2× (144 DPI)</option>
                  <option value={3}>3× (216 DPI)</option>
                </select>
              </label>
              <label className="flex items-center gap-2">
                Format
                <select
                  value={extractFormat}
                  onChange={(e) => setExtractFormat(e.target.value as 'image/png' | 'image/jpeg')}
                  className="rounded-md border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="image/png">PNG</option>
                  <option value="image/jpeg">JPG</option>
                </select>
              </label>
              {pages.length > 0 && (
                <button
                  type="button"
                  disabled={isZipping}
                  onClick={downloadAllPagesZip}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isZipping ? 'Creating ZIP...' : `Download All ZIP (${pages.length})`}
                </button>
              )}
            </div>
          </div>

          {pages.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pages.map((p) => (
                <div
                  key={p.pageNumber}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <LazyImage
                    src={p.previewUrl}
                    alt={`Page ${p.pageNumber}`}
                    wrapperClassName="h-56 w-full rounded border border-slate-200 bg-slate-50 dark:border-slate-800"
                    className="h-full w-full object-contain"
                  />
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="font-mono-tabular text-slate-600 dark:text-slate-400">
                      Page {p.pageNumber} · {p.width}×{p.height} · {formatBytes(p.blob.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const ext = extractFormat === 'image/png' ? 'png' : 'jpg';
                        const url = URL.createObjectURL(p.blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `page-${p.pageNumber}.${ext}`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        setTimeout(() => URL.revokeObjectURL(url), 3000);
                      }}
                      className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Download
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
