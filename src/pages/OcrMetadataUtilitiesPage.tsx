import React, {useEffect, useRef, useState} from 'react';
import JsBarcode from 'jsbarcode';
import JSZip from 'jszip';
import QRCode from 'qrcode';
import {Copy, Check, Download, RefreshCw, ScanText, Shield, Upload} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {formatBytes} from '../engine/compressionEngine';
import {canvasToBlob, encodeCanvasToIco} from '../engine/encoders';
import {decodeImageFile, releaseDecodedImage} from '../engine/imageDecoder';
import {saveHistoryRecord} from '../engine/historyDb';
import {LazyImage} from '../components/LoadingPrimitives';
import {UploadDropzone} from '../components/UploadDropzone';
import {detectOcrLanguage, OCR_LANGUAGE_OPTIONS, recognizePdfFile} from '../engine/ocrPipeline';
import {createOcrDocx} from '../engine/docxExport';
import {recognizeEnglishHandwritingRemote} from '../engine/remoteOcr';
import {prepareOcrCanvas, type OcrPreprocessMode} from '../engine/ocrPreprocessing';

type UtilTab = 'ocr' | 'metadata' | 'color' | 'qr' | 'compare' | 'base64' | 'favicon';

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToHsl(r: number, g: number, b: number): string {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export const OcrMetadataUtilitiesPage: React.FC<{initialTab: UtilTab}> = ({initialTab}) => {
  const {activeImage, clearActiveImage, navigate, privacyMode} = useStudio();
  const [tab, setTab] = useState<UtilTab>(initialTab);

  // OCR state
  const [ocrLang, setOcrLang] = useState('eng');
  const [ocrPdfFile, setOcrPdfFile] = useState<File | null>(null);
  const [ocrMode, setOcrMode] = useState<'printed' | 'handwriting'>('printed');
  const [ocrPreprocessMode, setOcrPreprocessMode] = useState<OcrPreprocessMode>('enhanced');
  const [ocrHandwritingEngine, setOcrHandwritingEngine] = useState<'tesseract' | 'trocr'>('tesseract');
  const [ocrRemoteConsent, setOcrRemoteConsent] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<{status: string; pct: number} | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  // Color Picker & Palette state
  const colorCanvasRef = useRef<HTMLCanvasElement>(null);
  const [pickedColor, setPickedColor] = useState<{r: number; g: number; b: number}>({r: 30, g: 64, b: 175});
  const [palette, setPalette] = useState<Array<{r: number; g: number; b: number; hex: string}>>([]);

  // QR & Barcode state
  const [qrInput, setQrInput] = useState('https://bgpic.vercel.app');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('BGPIC-2026-001');
  const barcodeSvgRef = useRef<SVGSVGElement>(null);

  // Compare Slider state
  const [compareSecondUrl, setCompareSecondUrl] = useState<string | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparePos, setComparePos] = useState(50);

  // Base64 & Copy feedback state
  const [base64Output, setBase64Output] = useState('');
  const [base64Input, setBase64Input] = useState('');
  const [copiedBase64, setCopiedBase64] = useState(false);
  const [copiedHex, setCopiedHex] = useState(false);
  const [isGeneratingFavicon, setIsGeneratingFavicon] = useState(false);
  const [faviconError, setFaviconError] = useState<string | null>(null);
  const [isStrippingMetadata, setIsStrippingMetadata] = useState(false);
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [isEncodingBase64, setIsEncodingBase64] = useState(false);
  const [base64Error, setBase64Error] = useState<string | null>(null);
  const [barcodeValid, setBarcodeValid] = useState(true);

  const isMountedRef = useRef(true);
  const activeOcrWorkerRef = useRef<Awaited<ReturnType<(typeof import('tesseract.js'))['createWorker']>> | null>(null);
  const remoteOcrAbortRef = useRef<AbortController | null>(null);
  const ocrRunIdRef = useRef(0);
  const skipInitialTabSyncRef = useRef(false);

  const copyToClipboard = async (text: string, onCopied: (ok: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onCopied(true);
      window.setTimeout(() => {
        if (isMountedRef.current) onCopied(false);
      }, 1800);
    } catch {
      onCopied(false);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      ocrRunIdRef.current++;
      if (activeOcrWorkerRef.current) {
        activeOcrWorkerRef.current.terminate().catch(() => {});
        activeOcrWorkerRef.current = null;
      }
      remoteOcrAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (skipInitialTabSyncRef.current) {
      skipInitialTabSyncRef.current = false;
      return;
    }
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    return () => {
      if (compareSecondUrl) URL.revokeObjectURL(compareSecondUrl);
    };
  }, [compareSecondUrl]);

  // Generate QR code live
  useEffect(() => {
    if (tab !== 'qr') return;
    if (!qrInput.trim()) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrInput, {width: 320, margin: 2})
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [qrInput, tab]);

  // Generate Barcode live
  useEffect(() => {
    if (tab !== 'qr' || !barcodeSvgRef.current) return;
    if (!barcodeInput.trim()) {
      barcodeSvgRef.current.innerHTML = '';
      setBarcodeValid(false);
      return;
    }
    try {
      JsBarcode(barcodeSvgRef.current, barcodeInput, {
        format: 'CODE128',
        width: 2,
        height: 70,
        displayValue: true,
        background: '#ffffff',
        lineColor: '#0f172a',
      });
      setBarcodeValid(true);
    } catch {
      barcodeSvgRef.current.innerHTML = '';
      setBarcodeValid(false);
    }
  }, [barcodeInput, tab]);

  // Draw color picker canvas & extract dominant palette
  useEffect(() => {
    if (tab !== 'color' || !activeImage || !colorCanvasRef.current) return;
    const c = colorCanvasRef.current;
    const scale = Math.min(1, 640 / Math.max(activeImage.width, activeImage.height));
    c.width = Math.max(1, Math.round(activeImage.width * scale));
    c.height = Math.max(1, Math.round(activeImage.height * scale));
    const ctx = c.getContext('2d', {willReadFrequently: true});
    if (!ctx) return;
    ctx.drawImage(activeImage.imageElement, 0, 0, c.width, c.height);

    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    const buckets = new Map<string, {r: number; g: number; b: number; count: number}>();
    const step = 16;
    for (let i = 0; i < data.length; i += 4 * step) {
      if (data[i + 3] < 128) continue;
      const qr = Math.round(data[i] / 32) * 32;
      const qg = Math.round(data[i + 1] / 32) * 32;
      const qb = Math.round(data[i + 2] / 32) * 32;
      const key = `${qr},${qg},${qb}`;
      const existing = buckets.get(key);
      if (existing) existing.count++;
      else buckets.set(key, {r: qr, g: qg, b: qb, count: 1});
    }
    const top = Array.from(buckets.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((cItem) => ({
        r: cItem.r,
        g: cItem.g,
        b: cItem.b,
        hex: rgbToHex(cItem.r, cItem.g, cItem.b),
      }));
    setPalette(top);
  }, [activeImage, tab]);

  const cancelOcr = () => {
    ocrRunIdRef.current++;
    const worker = activeOcrWorkerRef.current;
    activeOcrWorkerRef.current = null;
    setOcrProgress(null);
    setOcrError('OCR processing was cancelled.');
    if (worker) void worker.terminate().catch(() => {});
    remoteOcrAbortRef.current?.abort();
    remoteOcrAbortRef.current = null;
  };

  const runOcr = async () => {
    if (!activeImage && !ocrPdfFile) return;
    const runId = ++ocrRunIdRef.current;
    setOcrError(null);
    setOcrText('');
    setOcrProgress({status: 'Loading OCR engine...', pct: 2});
    let worker: Awaited<ReturnType<(typeof import('tesseract.js'))['createWorker']>> | null = null;
    let resolvedLanguage = ocrLang === 'auto' ? '' : ocrLang;
    const useRemoteHandwriting = ocrMode === 'handwriting' && ocrHandwritingEngine === 'trocr';
    if (useRemoteHandwriting && !['eng', 'auto'].includes(ocrLang)) { setOcrError('TrOCR small handwritten supports English only. Select English or switch to local Tesseract for Bengali and other languages.'); setOcrProgress(null); return; }
    if (useRemoteHandwriting && !ocrRemoteConsent) { setOcrError('Please confirm that you agree to send the image to your configured OCR server.'); setOcrProgress(null); return; }
    const createOcrWorker = async (language: string) => {
      const {createWorker} = await import('tesseract.js');
      const created = await createWorker(language, 1, {logger: (m: {status: string; progress: number}) => { if (!isMountedRef.current || ocrRunIdRef.current !== runId) return; setOcrProgress({status: m.status, pct: Math.min(35, Math.round((m.progress || 0) * 35))}); }});
      await created.setParameters({tessedit_pageseg_mode: (ocrMode === 'handwriting' ? 6 : 3) as unknown as Parameters<typeof created.setParameters>[0]['tessedit_pageseg_mode']});
      return created;
    };
    const resolveLanguage = async (source: HTMLCanvasElement) => {
      if (resolvedLanguage) return resolvedLanguage;
      setOcrProgress({status: 'Detecting text script...', pct: 8});
      const detected = await detectOcrLanguage(source);
      resolvedLanguage = detected.language;
      setOcrProgress({status: 'Detected ' + detected.script + '; using ' + resolvedLanguage, pct: 15});
      return resolvedLanguage;
    };
    const recognizeRemotePage = async (source: HTMLCanvasElement) => {
      const controller = new AbortController(); remoteOcrAbortRef.current = controller;
      try { return await recognizeEnglishHandwritingRemote(source, controller.signal); }
      finally { remoteOcrAbortRef.current = null; }
    };
    try {
      let extracted = '';
      if (ocrPdfFile) {
        extracted = await recognizePdfFile(ocrPdfFile, async (source, pageNumber, totalPages) => {
          if (!isMountedRef.current || ocrRunIdRef.current !== runId) throw new Error('OCR cancelled.');
          if (useRemoteHandwriting) { setOcrProgress({status: 'Remote handwriting OCR page ' + pageNumber + '/' + totalPages, pct: 35 + Math.round((pageNumber / totalPages) * 60)}); return await recognizeRemotePage(source); }
          if (!worker) { const language = await resolveLanguage(source); worker = await createOcrWorker(language); activeOcrWorkerRef.current = worker; }
          setOcrProgress({status: 'Processing PDF page ' + pageNumber + '/' + totalPages + ' · ' + resolvedLanguage, pct: 35 + Math.round((pageNumber / totalPages) * 60)});
          const prepared = prepareOcrCanvas(source, ocrPreprocessMode);
          try { const result = await worker!.recognize(prepared); return result.data.text; }
          finally { prepared.width = 0; prepared.height = 0; }
        }, (status) => { if (isMountedRef.current && ocrRunIdRef.current === runId) setOcrProgress({status, pct: 20}); });
      } else if (activeImage) {
        const prepared = prepareOcrCanvas(activeImage.imageElement, ocrPreprocessMode);
        try {
          if (useRemoteHandwriting) { setOcrProgress({status: 'Sending image to configured English handwriting OCR server...', pct: 35}); extracted = await recognizeRemotePage(prepared); }
          else { const language = await resolveLanguage(prepared); worker = await createOcrWorker(language); activeOcrWorkerRef.current = worker; const result = await worker.recognize(prepared); extracted = result.data.text; }
        } finally { prepared.width = 0; prepared.height = 0; }
      }
      if (isMountedRef.current && ocrRunIdRef.current === runId) setOcrText(extracted.trim() || '(No text detected)');
    } catch (err) {
      if (isMountedRef.current && ocrRunIdRef.current === runId) {
        setOcrError(err instanceof Error ? err.message : 'OCR failed. Check the selected language data and try again.');
      }
    } finally {
      if (activeOcrWorkerRef.current === worker) activeOcrWorkerRef.current = null;
      if (worker) {
        try { await worker.terminate(); } catch { /* cleanup */ }
      }
      if (isMountedRef.current && ocrRunIdRef.current === runId) setOcrProgress(null);
    }
  };

  const stripExifAndDownload = async () => {
    if (!activeImage || isStrippingMetadata) return;
    setIsStrippingMetadata(true);
    setMetadataError(null);
    const c = document.createElement('canvas');
    try {
      c.width = activeImage.width;
      c.height = activeImage.height;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable.');
      ctx.drawImage(activeImage.imageElement, 0, 0);
      const mime =
        activeImage.mimeType === 'image/png'
          ? 'image/png'
          : activeImage.mimeType === 'image/webp'
            ? 'image/webp'
            : 'image/jpeg';
      const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const blob = await canvasToBlob(c, mime, 0.94);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clean-no-exif-${activeImage.fileName.replace(/\.[^.]+$/, '')}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      await saveHistoryRecord(
        {
          tool: 'metadata',
          originalName: activeImage.fileName,
          originalSize: activeImage.originalSize,
          outputSize: blob.size,
          width: activeImage.width,
          height: activeImage.height,
          format: mime,
          previewCanvas: c,
          outputBlob: blob,
        },
        privacyMode
      );
    } catch (err) {
      setMetadataError(err instanceof Error ? err.message : 'Failed to strip EXIF metadata.');
    } finally {
      c.width = 0;
      c.height = 0;
      setIsStrippingMetadata(false);
    }
  };

  const generateFaviconZip = async () => {
    if (!activeImage || isGeneratingFavicon) return;
    setIsGeneratingFavicon(true);
    setFaviconError(null);
    const baseCanvas = document.createElement('canvas');
    try {
      const zip = new JSZip();
      const sizes = [16, 32, 48, 180, 192, 512];
      baseCanvas.width = 512;
      baseCanvas.height = 512;
      const bCtx = baseCanvas.getContext('2d');
      if (!bCtx) throw new Error('Canvas 2D context unavailable.');
      bCtx.drawImage(activeImage.imageElement, 0, 0, 512, 512);

      const icoBlob = await encodeCanvasToIco(baseCanvas, [16, 32, 48]);
      zip.file('favicon.ico', icoBlob);

      for (const s of sizes) {
        const c = document.createElement('canvas');
        try {
          c.width = s;
          c.height = s;
          const ctx = c.getContext('2d');
          if (!ctx) continue;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(activeImage.imageElement, 0, 0, s, s);
          const pngBlob = await canvasToBlob(c, 'image/png');
          zip.file(s === 180 ? 'apple-touch-icon.png' : `favicon-${s}x${s}.png`, pngBlob);
        } finally {
          c.width = 0;
          c.height = 0;
        }
      }

      const zipBlob = await zip.generateAsync({type: 'blob'});
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'favicon-pack.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setFaviconError(err instanceof Error ? err.message : 'Failed to generate favicon ZIP pack.');
    } finally {
      baseCanvas.width = 0;
      baseCanvas.height = 0;
      setIsGeneratingFavicon(false);
    }
  };

  const generateBase64 = async () => {
    if (!activeImage || isEncodingBase64) return;
    setIsEncodingBase64(true);
    setBase64Error(null);
    const c = document.createElement('canvas');
    try {
      const scale = Math.min(1, 4096 / Math.max(activeImage.width, activeImage.height));
      c.width = Math.max(1, Math.round(activeImage.width * scale));
      c.height = Math.max(1, Math.round(activeImage.height * scale));
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.drawImage(activeImage.imageElement, 0, 0, c.width, c.height);
      const blob = await canvasToBlob(c, 'image/png');
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Base64 encoding failed.'));
        reader.readAsDataURL(blob);
      });
      setBase64Output(dataUrl);
    } catch (err) {
      setBase64Output('');
      setBase64Error(err instanceof Error ? err.message : 'Base64 encoding failed.');
    } finally {
      c.width = 0;
      c.height = 0;
      setIsEncodingBase64(false);
    }
  };

  const navTabs: Array<{id: UtilTab; label: string; route: string}> = [
    {id: 'ocr', label: 'OCR (Image to Text)', route: '/tools/image-to-text'},
    {id: 'metadata', label: 'EXIF & Metadata', route: '/tools/image-metadata-viewer'},
    {id: 'color', label: 'Color & Palette', route: '/tools/image-color-tools'},
    {id: 'qr', label: 'QR & Barcode', route: '/tools/image-color-tools'},
    {id: 'compare', label: 'Image Compare', route: '/tools/image-color-tools'},
    {id: 'base64', label: 'Base64 Tools', route: '/tools/image-color-tools'},
    {id: 'favicon', label: 'Favicon Pack', route: '/tools/image-color-tools'},
  ];

  const pageHeading =
    tab === 'ocr'
      ? 'OCR Image to Text Converter'
      : tab === 'metadata'
        ? 'Image Metadata & EXIF Viewer'
        : 'Image Color Picker, QR & Utilities';

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 pb-6 dark:border-slate-800">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {pageHeading}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Extract text locally, inspect or strip EXIF metadata, sample color palettes, generate QR & barcodes, and package favicons.
            </p>
          </div>
          {activeImage && (
            <button
              type="button"
              onClick={clearActiveImage}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Replace Image
            </button>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-1.5 rounded-lg bg-slate-100 p-1.5 dark:bg-slate-900">
          {navTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                if (window.location.pathname !== item.route) {
                  skipInitialTabSyncRef.current = true;
                  navigate(item.route);
                }
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tools requiring an uploaded image */}
      {['ocr', 'metadata', 'color', 'compare', 'favicon'].includes(tab) && !activeImage && (
        <div className="mt-8 space-y-3">
          <UploadDropzone targetRoute={window.location.pathname || '/tools/image-color-tools'} />
          {tab === 'ocr' && (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-400 bg-blue-50/50 p-4 text-sm font-semibold text-blue-800 dark:border-blue-700 dark:bg-blue-950/20 dark:text-blue-300">
              <Upload className="h-4 w-4" /> Select a PDF document
              <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) { setOcrPdfFile(file); setOcrText(''); setOcrError(null); } e.currentTarget.value = ''; }} />
            </label>
          )}
        </div>
      )}

      {/* OCR */}
      {tab === 'ocr' && (activeImage || ocrPdfFile) && (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            {activeImage ? (
              <LazyImage
                src={activeImage.objectUrl}
                alt={activeImage.fileName}
                wrapperClassName="h-64 w-full rounded-lg border border-slate-200 dark:border-slate-700"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-sm dark:border-slate-700 dark:bg-slate-950">
                <ScanText className="mb-2 h-8 w-8 text-blue-600" />
                <strong>{ocrPdfFile?.name}</strong>
                <span className="mt-1 text-xs text-slate-500">PDF · {(ocrPdfFile!.size / 1048576).toFixed(2)} MB</span>
              </div>
            )}
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Add or replace PDF
              <input type="file" accept="application/pdf,.pdf" disabled={!!ocrProgress} onChange={(e) => { const file = e.target.files?.[0]; if (file) { setOcrPdfFile(file); setOcrText(''); setOcrError(null); } e.currentTarget.value = ''; }} className="mt-1 block w-full text-xs" />
            </label>
            {ocrPdfFile && (
              <button type="button" onClick={() => setOcrPdfFile(null)} className="text-left text-xs text-red-600">Remove PDF and use the selected image</button>
            )}

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Recognition Language
              <select
                value={ocrLang}
                onChange={(e) => setOcrLang(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="auto">Auto detect script (best effort)</option>
                {OCR_LANGUAGE_OPTIONS.map((option) => <option key={option.code} value={option.code}>{option.label} ({option.code})</option>)}
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Recognition mode
              <select value={ocrMode} onChange={(e) => setOcrMode(e.target.value as 'printed' | 'handwriting')} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800">
                <option value="printed">Printed text</option>
                <option value="handwriting">Handwriting</option>
              </select>
            </label>
            {ocrMode === 'handwriting' && (
              <>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Handwriting engine
                  <select value={ocrHandwritingEngine} onChange={(e) => setOcrHandwritingEngine(e.target.value as 'tesseract' | 'trocr')} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800">
                    <option value="tesseract">Tesseract segmentation (local, multilingual traineddata)</option>
                    <option value="trocr">TrOCR small handwritten (remote, English only)</option>
                  </select>
                </label>
                {ocrHandwritingEngine === 'trocr' && (
                  <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={ocrRemoteConsent} onChange={(e) => setOcrRemoteConsent(e.target.checked)} className="mt-0.5" />
                    I agree to send this image/PDF page to the configured OCR server. It is processed in memory and not intentionally stored.
                  </label>
                )}
              </>
            )}
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Image enhancement
              <select value={ocrPreprocessMode} onChange={(e) => setOcrPreprocessMode(e.target.value as OcrPreprocessMode)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800">
                <option value="original">Original image</option>
                <option value="enhanced">Grayscale + contrast (recommended)</option>
                <option value="binarized">Black & white (Otsu threshold)</option>
              </select>
            </label>
            <p className="text-[11px] text-slate-500">{ocrMode === 'handwriting' ? 'Experimental Tesseract segmentation only, not a handwriting-trained model. ' : ''}{ocrPreprocessMode === 'binarized' ? 'Black & white can remove fine Bengali vowel marks; switch to enhanced if characters are lost.' : ocrPreprocessMode === 'enhanced' ? 'Local grayscale and contrast normalization. Recommended for low-contrast scans and Bengali printed text.' : 'Recognizes the unmodified source pixels.'} Language data downloads on first use.</p>
            <div className="flex gap-2">
            <button
              type="button"
              disabled={!!ocrProgress || (!activeImage && !ocrPdfFile)}
              onClick={runOcr}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
            >
              <ScanText className="h-4 w-4" />
              {ocrProgress ? `${ocrProgress.pct}% · ${ocrProgress.status}` : ocrPdfFile ? 'Extract Text from PDF' : 'Extract Text from Image'}
            </button>
            {ocrProgress && (
              <button type="button" onClick={cancelOcr} className="rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">
                Cancel
              </button>
            )}
            </div>

            {ocrError && <p className="text-xs text-red-600">{ocrError}</p>}
          </div>

          <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Extracted Text</h2>
              {ocrText && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => copyToClipboard(ocrText, setCopiedText)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
                  >
                    {copiedText ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedText ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const payload = {
                        text: ocrText,
                        fileName: ocrPdfFile?.name || activeImage?.fileName || 'image',
                        language: ocrLang,
                        recognitionMode: ocrMode,
                        sourceType: ocrPdfFile ? 'pdf' : 'image',
                        exportedAt: new Date().toISOString(),
                      };
                      const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'extracted-text.json';
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      setTimeout(() => URL.revokeObjectURL(url), 3000);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
                  >
                    .JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([ocrText], {type: 'text/plain'});
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'extracted-text.txt';
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      setTimeout(() => URL.revokeObjectURL(url), 3000);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-blue-600"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .TXT
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const blob = await createOcrDocx(ocrText, ocrPdfFile?.name || activeImage?.fileName || 'Extracted OCR text');
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'extracted-text.docx';
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      setTimeout(() => URL.revokeObjectURL(url), 3000);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
                  >
                    .DOCX
                  </button>
                </div>
              )}
            </div>
            <textarea
              aria-label="Extracted OCR text"
              value={ocrText}
              onChange={(e) => setOcrText(e.target.value)}
              placeholder="Extracted text will appear here. PDF pages are processed locally in sequence..."
              className="mt-3 min-h-[260px] w-full flex-1 rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono-tabular text-xs leading-relaxed text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      )}

      {/* Metadata & EXIF */}
      {tab === 'metadata' && activeImage && (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">File Summary</h2>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 shrink-0">Filename</dt>
                <dd className="truncate font-mono-tabular font-medium">{activeImage.fileName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">MIME Type</dt>
                <dd className="font-mono-tabular">{activeImage.mimeType}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Dimensions</dt>
                <dd className="font-mono-tabular">
                  {activeImage.width} × {activeImage.height} px
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Original Size</dt>
                <dd className="font-mono-tabular">{formatBytes(activeImage.originalSize)}</dd>
              </div>
            </dl>

            <button
              type="button"
              disabled={isStrippingMetadata}
              onClick={stripExifAndDownload}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
            >
              <Shield className="h-4 w-4" />
              {isStrippingMetadata ? 'Stripping EXIF...' : 'Strip All EXIF & Download Clean Image'}
            </button>
            {metadataError && <p className="text-xs text-red-600">{metadataError}</p>}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">EXIF / Camera / GPS Tags</h2>
            {!activeImage.exif || Object.keys(activeImage.exif).length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No embedded EXIF, camera, or GPS metadata found in this image.
              </p>
            ) : (
              <div className="mt-4 max-h-96 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                {Object.entries(activeImage.exif)
                  .slice(0, 60)
                  .map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 py-2 text-xs">
                      <span className="font-medium text-slate-600 dark:text-slate-400">{k}</span>
                      <span className="truncate font-mono-tabular text-slate-900 dark:text-white">
                        {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Color Picker & Palette */}
      {tab === 'color' && activeImage && (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            <p className="mb-2 text-xs text-slate-500">Click anywhere on the image to sample a pixel color:</p>
            <canvas
              ref={colorCanvasRef}
              onClick={(e) => {
                const c = colorCanvasRef.current;
                if (!c || c.width === 0 || c.height === 0) return;
                const rect = c.getBoundingClientRect();
                const x = Math.max(0, Math.min(c.width - 1, Math.floor(((e.clientX - rect.left) / rect.width) * c.width)));
                const y = Math.max(0, Math.min(c.height - 1, Math.floor(((e.clientY - rect.top) / rect.height) * c.height)));
                const ctx = c.getContext('2d');
                if (!ctx) return;
                const p = ctx.getImageData(x, y, 1, 1).data;
                setPickedColor({r: p[0], g: p[1], b: p[2]});
              }}
              className="mx-auto block max-h-96 max-w-full w-auto h-auto cursor-crosshair rounded border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Sampled Color</h2>
              <button
                type="button"
                onClick={() => copyToClipboard(rgbToHex(pickedColor.r, pickedColor.g, pickedColor.b), setCopiedHex)}
                className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium dark:border-slate-700"
              >
                {copiedHex ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copiedHex ? 'Copied HEX' : 'Copy HEX'}
              </button>
            </div>
            <div className="flex items-center gap-4">
              <div
                className="h-16 w-16 rounded-lg border border-slate-300"
                style={{backgroundColor: rgbToHex(pickedColor.r, pickedColor.g, pickedColor.b)}}
              />
              <div className="space-y-1 font-mono-tabular text-xs">
                <p>HEX: {rgbToHex(pickedColor.r, pickedColor.g, pickedColor.b)}</p>
                <p>
                  RGB: rgb({pickedColor.r}, {pickedColor.g}, {pickedColor.b})
                </p>
                <p>HSL: {rgbToHsl(pickedColor.r, pickedColor.g, pickedColor.b)}</p>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Dominant Image Palette</h3>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {palette.map((c, idx) => (
                  <button
                    key={`${c.hex}-${idx}`}
                    type="button"
                    onClick={() => setPickedColor({r: c.r, g: c.g, b: c.b})}
                    className="rounded-lg border border-slate-200 p-2 text-left dark:border-slate-700"
                  >
                    <div className="h-8 w-full rounded" style={{backgroundColor: c.hex}} />
                    <p className="mt-1.5 font-mono-tabular text-[11px] font-medium">{c.hex}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QR & Barcode Generator */}
      {tab === 'qr' && (
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">QR Code Generator</h2>
            <input
              type="text"
              aria-label="QR code URL or text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Enter URL or text..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            {qrDataUrl && (
              <div className="flex flex-col items-center gap-4 pt-2">
                <LazyImage
                  src={qrDataUrl}
                  alt="Generated QR Code"
                  wrapperClassName="h-52 w-52 rounded border border-slate-200 bg-white p-2"
                  className="h-full w-full object-contain"
                />
                <a
                  href={qrDataUrl}
                  download="bgpic-qr.png"
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                >
                  <Download className="h-4 w-4" />
                  Download QR PNG
                </a>
              </div>
            )}
          </div>

          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Barcode Generator (Code 128)</h2>
            <input
              type="text"
              aria-label="Barcode SKU or text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Enter SKU or text..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-tabular text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex flex-col items-center gap-4 pt-2">
              <div className="rounded border border-slate-200 bg-white p-3">
                <svg ref={barcodeSvgRef} role="img" aria-label="Generated Code 128 barcode" />
              </div>
              <button
                type="button"
                disabled={!barcodeValid}
                onClick={() => {
                  if (!barcodeSvgRef.current || !barcodeValid) return;
                  const xml = new XMLSerializer().serializeToString(barcodeSvgRef.current);
                  const blob = new Blob([xml], {type: 'image/svg+xml'});
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'bgpic-barcode.svg';
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  setTimeout(() => URL.revokeObjectURL(url), 3000);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-600"
              >
                <Download className="h-4 w-4" />
                Download Barcode SVG
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Comparison */}
      {tab === 'compare' && activeImage && (
        <div className="mt-8 space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Side-by-Side Split Compare</h2>
              <p className="text-xs text-slate-500">Upload a second version to compare compression or edits.</p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white dark:bg-blue-600">
              <Upload className="h-4 w-4" />
              Select Second Image
              <input
                type="file"
                accept="image/*,.heic,.heif,.avif,.svg,.ico,.bmp,.tiff"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  setCompareError(null);
                  try {
                    const decoded = await decodeImageFile(f);
                    if (!isMountedRef.current) {
                      releaseDecodedImage(decoded);
                      return;
                    }
                    setCompareSecondUrl(decoded.objectUrl);
                    releaseDecodedImage({...decoded, objectUrl: ''});
                  } catch (err) {
                    if (isMountedRef.current) {
                      setCompareError(err instanceof Error ? err.message : 'Unable to load comparison image.');
                    }
                  }
                }}
              />
            </label>
          </div>

          {compareError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {compareError}
            </p>
          )}

          <div className="relative mx-auto flex h-[380px] max-w-3xl items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950 sm:h-[460px]">
            <img
              src={activeImage.objectUrl}
              alt="First image"
              loading="lazy"
              decoding="async"
              className="h-full w-full object-contain"
            />
            {compareSecondUrl && (
              <>
                <div
                  className="absolute inset-0 flex items-center justify-center overflow-hidden"
                  style={{clipPath: `inset(0 ${100 - comparePos}% 0 0)`}}
                >
                  <img
                    src={compareSecondUrl}
                    alt="Second image"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-white shadow-[0_0_6px_rgba(15,23,42,0.65)]"
                  style={{left: `${comparePos}%`}}
                >
                  <div className="absolute top-1/2 -left-3 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-[10px] font-bold text-slate-800 shadow-sm">
                    ⇄
                  </div>
                </div>
              </>
            )}
          </div>

          {compareSecondUrl && (
            <div className="mx-auto max-w-3xl space-y-1">
              <input
                type="range"
                min={0}
                max={100}
                value={comparePos}
                aria-label="Split compare position"
                onChange={(e) => setComparePos(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <div className="flex justify-between font-mono-tabular text-[11px] text-slate-500">
                <span>Second Image ({comparePos}%)</span>
                <span>Original ({100 - comparePos}%)</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Base64 */}
      {tab === 'base64' && (
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Image to Base64 Data URI</h2>
              {base64Output && (
                <button
                  type="button"
                  onClick={() => copyToClipboard(base64Output, setCopiedBase64)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
                >
                  {copiedBase64 ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedBase64 ? 'Copied' : 'Copy Base64'}
                </button>
              )}
            </div>
            {activeImage ? (
              <button
                type="button"
                disabled={isEncodingBase64}
                onClick={generateBase64}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 dark:bg-blue-600"
              >
                {isEncodingBase64 ? 'Encoding Base64...' : 'Encode Active Image to Base64'}
              </button>
            ) : (
              <p className="text-xs text-slate-500">Upload an image on the Home or Editor page first.</p>
            )}
            {base64Error && <p className="text-xs text-red-600">{base64Error}</p>}
            <textarea
              readOnly
              aria-label="Generated Base64 data URI output"
              value={base64Output}
              placeholder="Base64 Data URI will appear here..."
              className="h-48 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Base64 to Image Preview</h2>
            <textarea
              aria-label="Paste Base64 data URI to preview"
              value={base64Input}
              onChange={(e) => setBase64Input(e.target.value)}
              placeholder="Paste data:image/...;base64,... string"
              className="h-32 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            {base64Input.trim().startsWith('data:image/') && (() => {
              const trimmed = base64Input.trim();
              const subtypeMatch = /^data:image\/([a-z0-9+.-]+)/i.exec(trimmed);
              const rawSub = subtypeMatch?.[1]?.toLowerCase() || 'png';
              const ext = rawSub === 'jpeg' ? 'jpg' : rawSub.startsWith('svg') ? 'svg' : rawSub;
              return (
                <div className="space-y-2">
                  <LazyImage
                    src={trimmed}
                    alt="Decoded Base64 preview"
                    wrapperClassName="h-40 w-full rounded border border-slate-200"
                    className="h-full w-full object-contain"
                  />
                  <a
                    href={trimmed}
                    download={`decoded-base64.${ext}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-blue-600"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Decoded Image
                  </a>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Favicon Pack */}
      {tab === 'favicon' && activeImage && (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Favicon & App Icon Pack</h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Generates multi-size favicon.ico (16, 32, 48px), apple-touch-icon.png (180×180), and PNG sizes (16–512px) in one ZIP.
              </p>
            </div>
            <button
              type="button"
              disabled={isGeneratingFavicon}
              onClick={generateFaviconZip}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
            >
              <Download className="h-4 w-4" />
              {isGeneratingFavicon ? 'Packaging ZIP...' : 'Download Favicon Pack ZIP'}
            </button>
          </div>
          {faviconError && <p className="mt-3 text-xs text-red-600">{faviconError}</p>}
        </div>
      )}
    </div>
  );
};
